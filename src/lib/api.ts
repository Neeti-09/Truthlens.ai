import type {
  AssistantMessage,
  ConfigStatus,
  ScanContentType,
  ScanRecord,
  ScanStats,
  UserSettings,
} from '../types/scan';

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(url, {
      ...init,
      credentials: 'same-origin',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      if (!timedOut && externalSignal?.aborted) {
        throw new Error('Request cancelled.');
      }
      throw new Error(
        'The analysis request timed out. The AI provider may be temporarily busy—please retry.',
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

async function readJsonResponse<T>(res: Response): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();

  if (!contentType.includes('application/json')) {
    const trimmed = rawText.trim().slice(0, 140);
    if (trimmed.toLowerCase().startsWith('<!doctype') || trimmed.toLowerCase().startsWith('<html')) {
      throw new Error(
        `Server returned an HTML page instead of JSON (HTTP ${res.status}). Ensure the API server is running and the endpoint is reachable.`,
      );
    }
    throw new Error(
      `Unexpected non-JSON response from server (HTTP ${res.status}${contentType ? `, ${contentType}` : ''}).`,
    );
  }

  let parsed: unknown;
  try {
    parsed = rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new Error(`Invalid JSON received from server (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errObj = (typeof parsed === 'object' && parsed !== null ? parsed : {}) as {
      error?: string;
      message?: string;
    };
    throw new Error(errObj.error || errObj.message || `Request failed (${res.status})`);
  }

  return parsed as T;
}

export async function fetchConfigStatus(): Promise<ConfigStatus> {
  const res = await fetchWithTimeout(
    '/api/config-status',
    { headers: { Accept: 'application/json' } },
    15000,
  );
  return readJsonResponse<ConfigStatus>(res);
}

export async function fetchSettings(): Promise<UserSettings> {
  const res = await fetchWithTimeout(
    '/api/settings',
    { headers: { Accept: 'application/json' } },
    15000,
  );
  return readJsonResponse<UserSettings>(res);
}

export async function saveSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const res = await fetchWithTimeout(
    '/api/settings',
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(partial),
    },
    15000,
  );
  return readJsonResponse<UserSettings>(res);
}

export async function fetchScans(): Promise<{ scans: ScanRecord[]; stats: ScanStats }> {
  const res = await fetchWithTimeout(
    '/api/scans',
    { headers: { Accept: 'application/json' } },
    15000,
  );
  return readJsonResponse<{ scans: ScanRecord[]; stats: ScanStats }>(res);
}

export async function deleteScan(id: string): Promise<{ deleted: boolean; stats: ScanStats }> {
  const res = await fetchWithTimeout(
    `/api/scans/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    },
    15000,
  );
  return readJsonResponse<{ deleted: boolean; stats: ScanStats }>(res);
}

export async function clearScans(): Promise<{ cleared: boolean; stats: ScanStats }> {
  const res = await fetchWithTimeout(
    '/api/scans',
    {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    },
    15000,
  );
  return readJsonResponse<{ cleared: boolean; stats: ScanStats }>(res);
}

async function consumeSseFrames(
  body: ReadableStream<Uint8Array>,
  onEvent: (eventName: string, payload: Record<string, unknown>) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const processFrame = (frame: string) => {
    const lines = frame.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
    } catch {
      return;
    }
    onEvent(eventName, payload);
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sepIdx = buffer.search(/\r?\n\r?\n/);
    while (sepIdx !== -1) {
      const frame = buffer.slice(0, sepIdx);
      const matchLen = buffer.slice(sepIdx).startsWith('\r\n\r\n') ? 4 : 2;
      buffer = buffer.slice(sepIdx + matchLen);
      if (frame.trim()) {
        processFrame(frame);
      }
      sepIdx = buffer.search(/\r?\n\r?\n/);
    }
  }

  const tail = decoder.decode();
  if (tail) buffer += tail;
  if (buffer.trim()) {
    processFrame(buffer);
  }
}

export async function submitScan(params: {
  contentType: ScanContentType;
  textInput?: string;
  urlInput?: string;
  qrPayload?: string;
  file?: File | null;
  onProgress?: (message: string) => void;
  signal?: AbortSignal;
}): Promise<ScanRecord> {
  const formData = new FormData();
  formData.append('contentType', params.contentType);
  if (params.textInput) formData.append('textInput', params.textInput);
  if (params.urlInput) formData.append('urlInput', params.urlInput);
  if (params.qrPayload) formData.append('qrPayload', params.qrPayload);
  if (params.file) formData.append('file', params.file);

  const wantsStream = Boolean(params.onProgress);
  const res = await fetchWithTimeout(
    wantsStream ? '/api/scan?stream=1' : '/api/scan',
    {
      method: 'POST',
      headers: {
        Accept: wantsStream ? 'text/event-stream, application/json' : 'application/json',
      },
      body: formData,
    },
    65000,
    params.signal,
  );

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('text/event-stream') || !res.body) {
    return readJsonResponse<ScanRecord>(res);
  }

  let finalRecord: ScanRecord | null = null;
  await consumeSseFrames(res.body, (eventName, payload) => {
    if (eventName === 'progress' && typeof payload.message === 'string') {
      params.onProgress?.(payload.message);
    } else if (eventName === 'error') {
      const msg = typeof payload.error === 'string' ? payload.error : 'Scan failed.';
      throw new Error(msg);
    } else if (eventName === 'result' && payload.record && typeof payload.record === 'object') {
      finalRecord = payload.record as ScanRecord;
    }
  });

  if (!finalRecord) {
    throw new Error('Analysis stream closed before delivering a complete report. Please retry.');
  }

  return finalRecord;
}

export async function sendAssistantMessage(params: {
  message: string;
  language: 'en' | 'hi';
  scanId?: string;
  history: AssistantMessage[];
  onToken?: (partialReply: string) => void;
  signal?: AbortSignal;
}): Promise<{ reply: string; provider: 'adaption' | 'gemini'; model: string }> {
  const wantsStream = Boolean(params.onToken);
  const res = await fetchWithTimeout(
    wantsStream ? '/api/assistant?stream=1' : '/api/assistant',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: wantsStream ? 'text/event-stream, application/json' : 'application/json',
      },
      body: JSON.stringify({
        message: params.message,
        language: params.language,
        scanId: params.scanId,
        history: params.history,
      }),
    },
    45000,
    params.signal,
  );

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('text/event-stream') || !res.body) {
    return readJsonResponse<{ reply: string; provider: 'adaption' | 'gemini'; model: string }>(res);
  }

  let finalResult: { reply: string; provider: 'adaption' | 'gemini'; model: string } | null = null;
  await consumeSseFrames(res.body, (eventName, payload) => {
    if (eventName === 'token' && typeof payload.partial === 'string') {
      params.onToken?.(payload.partial);
    } else if (eventName === 'error') {
      const msg = typeof payload.error === 'string' ? payload.error : 'Assistant request failed.';
      throw new Error(msg);
    } else if (eventName === 'result' && typeof payload.reply === 'string') {
      finalResult = payload as { reply: string; provider: 'adaption' | 'gemini'; model: string };
    }
  });

  if (!finalResult) {
    throw new Error('Assistant stream closed before finishing. Please retry.');
  }

  return finalResult;
}
