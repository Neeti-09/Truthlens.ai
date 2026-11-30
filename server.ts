import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { getProviderAvailability, runAssistantChat } from './server/aiAnalyzer.ts';
import { executeScanPipeline, ValidationError, type ScanTimings } from './server/pipeline.ts';
import {
  clearAllScans,
  computeScanStats,
  deleteScanById,
  getAllScans,
  getScanById,
  getSettings,
  saveScan,
  updateSettings,
} from './server/storage.ts';
import type { AssistantMessage, ScanContentType } from './src/types/scan.ts';

const VALID_CONTENT_TYPES = new Set<ScanContentType>([
  'message',
  'email',
  'url',
  'qr',
  'payment_image',
  'document',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB
  },
});

function resolveServerPort(): number {
  const portArgIdx = process.argv.findIndex((arg) => arg === '--port' || arg === '-p');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const parsed = Number(process.argv[portArgIdx + 1]);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  const inlinePortArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (inlinePortArg) {
    const parsed = Number(inlinePortArg.split('=')[1]);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT || 3000);
  const envPort = Number(process.env.PORT || 0);
  const nginxPort = Number(process.env.NGINX_PORT || 0);
  if (envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return defaultAppPort > 0 ? defaultAppPort : 3000;
}

async function startServer() {
  const app = express();
  const port = resolveServerPort();

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'TruthLens AI' });
  });

  app.get('/api/config-status', (_req, res) => {
    res.json(getProviderAvailability());
  });

  app.get('/api/settings', (_req, res) => {
    res.json(getSettings());
  });

  app.patch('/api/settings', async (req, res) => {
    try {
      const updated = await updateSettings(req.body || {});
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to update settings',
      });
    }
  });

  app.get('/api/scans', (_req, res) => {
    const scans = getAllScans();
    const stats = computeScanStats(scans);
    res.json({ scans, stats });
  });

  app.get('/api/scans/:id', (req, res) => {
    const scan = getScanById(req.params.id);
    if (!scan) {
      return res.status(404).json({ error: 'Scan report not found' });
    }
    return res.json(scan);
  });

  app.delete('/api/scans/:id', async (req, res) => {
    const deleted = await deleteScanById(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Scan report not found' });
    }
    const scans = getAllScans();
    return res.json({ deleted: true, stats: computeScanStats(scans) });
  });

  app.delete('/api/scans', async (_req, res) => {
    await clearAllScans();
    return res.json({ cleared: true, stats: computeScanStats([]) });
  });

  app.post('/api/scan', upload.single('file'), async (req, res) => {
    const wantsStream =
      req.query?.stream === '1' ||
      String(req.headers.accept || '')
        .toLowerCase()
        .includes('text/event-stream');

    let sseStarted = false;
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const writeSseEvent = (event: string, payload: unknown) => {
      if (clientClosed || res.writableEnded) return;
      if (!sseStarted) {
        sseStarted = true;
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      }
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const rawType = String(req.body?.contentType || '').trim() as ScanContentType;
      if (!VALID_CONTENT_TYPES.has(rawType)) {
        return res.status(400).json({ error: 'Invalid or unsupported contentType.' });
      }

      const reqStart = Date.now();
      const timings: ScanTimings = {
        validateExtractMs: 0,
        urlInspectMs: 0,
        heuristicsMs: 0,
        aiMs: 0,
        verifyMs: 0,
        totalPipelineMs: 0,
        aiMetrics: {},
      };
      const settings = getSettings();
      const record = await executeScanPipeline(
        {
          contentType: rawType,
          textInput: typeof req.body?.textInput === 'string' ? req.body.textInput : undefined,
          urlInput: typeof req.body?.urlInput === 'string' ? req.body.urlInput : undefined,
          qrPayload: typeof req.body?.qrPayload === 'string' ? req.body.qrPayload : undefined,
          file: req.file
            ? {
                buffer: req.file.buffer,
                originalname: req.file.originalname,
                mimetype: req.file.mimetype,
                size: req.file.size,
              }
            : undefined,
          preferredEngine: settings.preferredEngine,
        },
        {
          timingsOut: timings,
          onProgress: wantsStream ? (evt) => writeSseEvent('progress', evt) : undefined,
          bypassCache: req.query?.nocache === '1',
        },
      );

      if (wantsStream) {
        writeSseEvent('progress', {
          stage: 'saving',
          message: 'Finalizing safety report...',
        });
      }

      const storeStart = Date.now();
      await saveScan(record);
      const storeMs = Date.now() - storeStart;
      const totalMs = Date.now() - reqStart;

      if (sseStarted) {
        writeSseEvent('result', { record });
        if (!res.writableEnded) res.end();
        return;
      }

      const aiDesc = [
        timings.cached ? 'cached=1' : '',
        timings.aiMetrics.mode ? `mode=${timings.aiMetrics.mode}` : '',
        timings.aiMetrics.streamed ? 'stream=1' : '',
        timings.aiMetrics.ttftMs != null ? `ttft=${timings.aiMetrics.ttftMs}` : '',
        timings.aiMetrics.promptTokens != null ? `pt=${timings.aiMetrics.promptTokens}` : '',
        timings.aiMetrics.completionTokens != null ? `ct=${timings.aiMetrics.completionTokens}` : '',
        timings.aiMetrics.reasoningTokens != null ? `rt=${timings.aiMetrics.reasoningTokens}` : '',
        `att=${timings.aiMetrics.attempts ?? 1}`,
      ]
        .filter(Boolean)
        .join(' ');
      res.setHeader(
        'Server-Timing',
        [
          `extract;dur=${timings.validateExtractMs}`,
          `url;dur=${timings.urlInspectMs}`,
          `heur;dur=${timings.heuristicsMs}`,
          `ai;dur=${timings.aiMs};desc="${aiDesc}"`,
          `verify;dur=${timings.verifyMs}`,
          `store;dur=${storeMs}`,
          `total;dur=${totalMs}`,
        ].join(', '),
      );
      return res.json(record);
    } catch (err) {
      if (err instanceof ValidationError) {
        if (sseStarted) {
          writeSseEvent('error', { error: err.message, code: err.code });
          if (!res.writableEnded) res.end();
          return;
        }
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Uploaded file exceeds the 8 MB limit.', code: 'FILE_TOO_LARGE' });
      }
      console.error('Scan pipeline error:', err);
      const message = err instanceof Error ? err.message : 'Analysis failed due to a server error.';
      if (sseStarted) {
        writeSseEvent('error', { error: message, code: 'SCAN_FAILED' });
        if (!res.writableEnded) res.end();
        return;
      }
      return res.status(500).json({ error: message, code: 'SCAN_FAILED' });
    }
  });

  app.post('/api/assistant', async (req, res) => {
    const wantsStream =
      req.query?.stream === '1' ||
      String(req.headers.accept || '')
        .toLowerCase()
        .includes('text/event-stream');

    let sseStarted = false;
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const writeSseEvent = (event: string, payload: unknown) => {
      if (clientClosed || res.writableEnded) return;
      if (!sseStarted) {
        sseStarted = true;
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      }
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const userMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!userMessage) {
        return res.status(400).json({ error: 'Please enter a question for TruthLens AI Assistant.' });
      }
      const language = req.body?.language === 'hi' ? 'hi' : 'en';
      const scanId = typeof req.body?.scanId === 'string' ? req.body.scanId : undefined;
      const rawHistory: unknown[] = Array.isArray(req.body?.history) ? req.body.history : [];
      const history: AssistantMessage[] = rawHistory
        .filter(
          (m: unknown): m is AssistantMessage =>
            typeof m === 'object' &&
            m !== null &&
            ((m as AssistantMessage).role === 'user' || (m as AssistantMessage).role === 'assistant') &&
            typeof (m as AssistantMessage).content === 'string',
        )
        .slice(-8)
        .map((m: AssistantMessage) => ({ ...m, content: m.content.slice(0, 2000) }));

      const scanContext = scanId ? getScanById(scanId) : null;
      const settings = getSettings();

      const result = await runAssistantChat({
        preferredEngine: settings.preferredEngine,
        language,
        scanContext,
        history,
        userMessage: userMessage.slice(0, 2000),
        onToken: wantsStream ? (partial) => writeSseEvent('token', { partial }) : undefined,
      });

      if (sseStarted) {
        writeSseEvent('result', result);
        if (!res.writableEnded) res.end();
        return;
      }

      return res.json(result);
    } catch (err) {
      console.error('Assistant error:', err);
      const message = err instanceof Error ? err.message : 'Assistant request failed.';
      const status = message.includes('not configured') ? 424 : 500;
      if (sseStarted) {
        writeSseEvent('error', { error: message, code: 'ASSISTANT_ERROR' });
        if (!res.writableEnded) res.end();
        return;
      }
      return res.status(status).json({ error: message, code: 'ASSISTANT_ERROR' });
    }
  });

  // Guarantee unmatched /api/* routes return structured JSON instead of SPA HTML fallback
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'API_ROUTE_NOT_FOUND',
    });
  });

  // Express JSON error handler for /api/* middleware errors (e.g. multer, malformed JSON)
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (!req.path.startsWith('/api')) {
        return next(err);
      }
      if (err instanceof multer.MulterError) {
        const msg =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Uploaded file exceeds the 8 MB limit.'
            : `File upload error: ${err.message}`;
        return res.status(400).json({ error: msg, code: err.code });
      }
      if (err instanceof SyntaxError && 'body' in err) {
        return res.status(400).json({ error: 'Malformed JSON request body.', code: 'INVALID_JSON' });
      }
      if (err instanceof ValidationError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      console.error('Unhandled API error:', err);
      const message = err instanceof Error ? err.message : 'Internal server error.';
      return res.status(500).json({ error: message, code: 'INTERNAL_SERVER_ERROR' });
    },
  );

  // Serve Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`TruthLens AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
