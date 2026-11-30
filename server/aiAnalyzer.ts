import { GoogleGenAI, Type } from '@google/genai';
import type {
  AssistantMessage,
  ConfidenceLevel,
  DetectedSignal,
  ExtractedPaymentDetails,
  PreferredAiEngine,
  PsychologicalTactic,
  RiskLevel,
  SafeStep,
  ScanContentType,
  ScanRecord,
  UrlInspectionResult,
} from '../src/types/scan.ts';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export function getAdaptionModel(): string {
  return process.env.ADAPTION_MODEL?.trim() || 'qwen3.5-397b';
}

export function getProviderAvailability() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const adaptionConfigured = Boolean(process.env.ADAPTION_API_KEY?.trim());
  return {
    geminiConfigured,
    adaptionConfigured,
    geminiModel: GEMINI_MODEL,
    adaptionModel: getAdaptionModel(),
    anyAiConfigured: geminiConfigured || adaptionConfigured,
  };
}

export function resolveAiProvider(
  preferred: PreferredAiEngine,
  hasMultimodalAttachment: boolean,
): { provider: 'adaption' | 'gemini'; model: string } | { error: string } {
  const avail = getProviderAvailability();
  if (!avail.anyAiConfigured) {
    return {
      error:
        'AI engine is not configured. Add GEMINI_API_KEY or ADAPTION_API_KEY in Settings > Secrets on the server to run live analysis.',
    };
  }

  if (preferred === 'adaption') {
    if (!avail.adaptionConfigured) {
      return {
        error:
          'Adaption AI is selected in Settings, but ADAPTION_API_KEY is not configured on the server. Switch engine to Auto or Gemini in Settings, or add ADAPTION_API_KEY.',
      };
    }
    if (hasMultimodalAttachment && avail.geminiConfigured) {
      // Fall back to Gemini for multimodal image/PDF inspection when Adaption text model cannot inspect pixels directly
      return { provider: 'gemini', model: avail.geminiModel };
    }
    return { provider: 'adaption', model: avail.adaptionModel };
  }

  if (preferred === 'gemini') {
    if (!avail.geminiConfigured) {
      return {
        error:
          'Gemini AI is selected in Settings, but GEMINI_API_KEY is not configured on the server.',
      };
    }
    return { provider: 'gemini', model: avail.geminiModel };
  }

  // Auto mode: prefer Adaption AI for text/URL/QR if configured, and Gemini for multimodal or when Adaption isn't set
  if (hasMultimodalAttachment && avail.geminiConfigured) {
    return { provider: 'gemini', model: avail.geminiModel };
  }
  if (avail.adaptionConfigured) {
    return { provider: 'adaption', model: avail.adaptionModel };
  }
  return { provider: 'gemini', model: avail.geminiModel };
}

export interface AiAnalysisPayload {
  riskLevel: RiskLevel;
  riskScore: number | null;
  confidence: ConfidenceLevel;
  summary: string;
  observedSignals: Array<{
    category: string;
    title: string;
    detail: string;
    evidence: string;
    signalType: 'observed_evidence' | 'ai_inference';
    severity: 'info' | 'warning' | 'danger';
  }>;
  psychologicalTactics: PsychologicalTactic[];
  safeNextSteps: SafeStep[];
  safeReplySuggestions: string[];
  limitations: string[];
  extractedTextFromVisual?: string;
  paymentDetails?: ExtractedPaymentDetails;
}

export interface AiCallMetrics {
  provider: 'adaption' | 'gemini';
  model: string;
  mode?: string;
  aiMs: number;
  ttftMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  reasoningTokens?: number;
  attempts: number;
  streamed: boolean;
}

const VALID_RISK_LEVELS: RiskLevel[] = [
  'Low Risk',
  'Medium Risk',
  'High Risk',
  'Critical Risk',
  'Unable to Determine',
];

const VALID_CONFIDENCE: ConfidenceLevel[] = ['Low', 'Moderate', 'High'];

function buildSystemInstruction(contentType: ScanContentType): string {
  let typeRule =
    '- Provide 1-2 short, firm safeReplySuggestions tailored to the message (or [] if none apply).';
  if (contentType === 'payment_image') {
    typeRule =
      '- Extract legible paymentDetails (amount, recipient, transactionId, dateTime, paymentApp, statusText). Never claim a payment is definitively genuine/fake from pixels alone; always advise verifying settlement inside the official bank/UPI app.';
  } else if (contentType === 'url' || contentType === 'qr') {
    typeRule =
      '- Never treat HTTPS alone as proof of safety. Ground findings strictly in the URL/redirect data provided; set safeReplySuggestions to [].';
  } else if (contentType === 'document') {
    typeRule =
      '- Focus on observable red flags (upfront fees, unverified domains, salary anomalies, pressure tactics) without accusing named companies without direct evidence; provide 1-2 short safeReplySuggestions when helpful.';
  }

  return `You are TruthLens AI, an evidence-based scam-analysis engine ("Don't just detect the threat. Explain the trap. Help users avoid it.").

RULES:
1. GROUNDING: Every observedSignals item MUST quote an exact verbatim phrase, URL part, or extracted value in "evidence". Never invent WHOIS/domain age, blocklists, redirects, OTP requests, or webpage content not in the input.
2. NO UNSUPPORTED CLAIMS: Never claim OTP, PIN, CVV, or credential theft unless explicitly supported by words in the input.
3. NO ABSOLUTE LABELS: Never write "confirmed phishing", "confirmed scam", "proven fraud", or "definitely malicious"; use "high-probability suspected phishing indicators" or "suspicious patterns".
4. OBSERVATION VS INFERENCE: Tag signalType "observed_evidence" (direct verbatim facts) or "ai_inference" (contextual interpretation). Set psychologicalTactics.basis "observed" ONLY when quoteOrTrigger quotes exact input text, else "inferred".
5. RISK VS CONFIDENCE: riskLevel/riskScore (Low 0-24, Medium 25-54, High 55-79, Critical 80-100, Unable null) measures indicator severity; confidence ("Low"|"Moderate"|"High") measures evidence completeness (lower to Moderate/Low if redirectsChecked is false or host unreachable).
6. ACTIONS & LIMITATIONS: Match safeNextSteps to threat level (no helpline reporting for Low Risk; for Indian financial/KYC/UPI threats mention official app check + cybercrime.gov.in / 1930 if someone interacted). Omit URL limitation if already in url.limitation.
7. CONCISE OUTPUT: Keep every text field under 22 words, avoid repeating knownFlags verbatim, and output compact minified single-line JSON (no indentation).
${typeRule}
Content type: "${contentType}". Return strictly valid minified JSON.`;
}

function buildUserPrompt(params: {
  contentType: ScanContentType;
  textContent: string;
  qrPayload?: string;
  urlInspection?: UrlInspectionResult;
  deterministicSignals: DetectedSignal[];
  fileName?: string;
}): string {
  const payload: Record<string, unknown> = {
    type: params.contentType,
    text: params.textContent.slice(0, 8000) || '(none)',
  };
  if (params.fileName) payload.file = params.fileName;
  if (params.qrPayload) payload.qr = params.qrPayload;
  if (params.urlInspection) {
    payload.url = {
      normalized: params.urlInspection.normalizedUrl,
      https: params.urlInspection.isHttps,
      redirectsChecked: params.urlInspection.redirectsChecked,
      ...(params.urlInspection.finalUrl ? { finalUrl: params.urlInspection.finalUrl } : {}),
      ...(params.urlInspection.redirectChain.length > 1
        ? { redirects: params.urlInspection.redirectChain }
        : {}),
      ...(params.urlInspection.lookalikeTarget
        ? { lookalike: params.urlInspection.lookalikeTarget }
        : {}),
      ...(params.urlInspection.limitationNote
        ? { limitation: params.urlInspection.limitationNote }
        : {}),
    };
  }
  if (params.deterministicSignals.length > 0) {
    payload.knownFlags = params.deterministicSignals.map(
      (s) => `${s.severity.toUpperCase()}: ${s.title}${s.evidence ? ` [${s.evidence}]` : ''}`,
    );
  }
  return JSON.stringify(payload);
}

function normalizeAiPayload(raw: unknown): AiAnalysisPayload {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;

  const riskLevel = VALID_RISK_LEVELS.includes(obj.riskLevel as RiskLevel)
    ? (obj.riskLevel as RiskLevel)
    : 'Unable to Determine';

  let riskScore: number | null = null;
  if (riskLevel !== 'Unable to Determine' && typeof obj.riskScore === 'number' && Number.isFinite(obj.riskScore)) {
    riskScore = Math.max(0, Math.min(100, Math.round(obj.riskScore)));
  }

  const confidence = VALID_CONFIDENCE.includes(obj.confidence as ConfidenceLevel)
    ? (obj.confidence as ConfidenceLevel)
    : 'Moderate';

  const summary =
    typeof obj.summary === 'string' && obj.summary.trim()
      ? obj.summary.trim()
      : 'Analysis completed based on the submitted evidence.';

  const observedSignals = Array.isArray(obj.observedSignals)
    ? obj.observedSignals
        .filter((s): s is Record<string, unknown> => typeof s === 'object' && s !== null)
        .map((s) => ({
          category: typeof s.category === 'string' ? s.category : 'Content Signal',
          title: typeof s.title === 'string' ? s.title : 'Observed indicator',
          detail: typeof s.detail === 'string' ? s.detail.trim() : '',
          evidence: typeof s.evidence === 'string' ? s.evidence.trim() : '',
          signalType:
            s.signalType === 'observed_evidence'
              ? ('observed_evidence' as const)
              : ('ai_inference' as const),
          severity:
            s.severity === 'danger' || s.severity === 'warning' || s.severity === 'info'
              ? (s.severity as 'danger' | 'warning' | 'info')
              : ('warning' as const),
        }))
        .filter((s) => s.detail.length > 0)
    : [];

  const psychologicalTactics: PsychologicalTactic[] = Array.isArray(obj.psychologicalTactics)
    ? obj.psychologicalTactics
        .filter((t): t is Record<string, unknown> => typeof t === 'object' && t !== null)
        .map((t) => ({
          tactic: typeof t.tactic === 'string' ? t.tactic : 'Social Engineering',
          basis: t.basis === 'observed' ? ('observed' as const) : ('inferred' as const),
          explanation: typeof t.explanation === 'string' ? t.explanation : '',
          quoteOrTrigger: typeof t.quoteOrTrigger === 'string' ? t.quoteOrTrigger : undefined,
        }))
        .filter((t) => t.explanation.length > 0)
    : [];

  const safeNextSteps: SafeStep[] = Array.isArray(obj.safeNextSteps)
    ? obj.safeNextSteps
        .filter((st): st is Record<string, unknown> => typeof st === 'object' && st !== null)
        .map((st) => ({
          title: typeof st.title === 'string' ? st.title : 'Verify independently',
          description: typeof st.description === 'string' ? st.description : '',
          priority:
            st.priority === 'immediate' || st.priority === 'verify' || st.priority === 'report'
              ? (st.priority as 'immediate' | 'verify' | 'report')
              : ('verify' as const),
        }))
        .filter((st) => st.description.length > 0)
    : [];

  const safeReplySuggestions = Array.isArray(obj.safeReplySuggestions)
    ? obj.safeReplySuggestions.filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
    : [];

  const limitations = Array.isArray(obj.limitations)
    ? obj.limitations.filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
    : [];

  const extractedTextFromVisual =
    typeof obj.extractedTextFromVisual === 'string' && obj.extractedTextFromVisual.trim()
      ? obj.extractedTextFromVisual.trim()
      : undefined;

  let paymentDetails: ExtractedPaymentDetails | undefined;
  if (typeof obj.paymentDetails === 'object' && obj.paymentDetails !== null) {
    const pd = obj.paymentDetails as Record<string, unknown>;
    const cleaned: ExtractedPaymentDetails = {
      amount: typeof pd.amount === 'string' && pd.amount.trim() ? pd.amount.trim() : undefined,
      recipient: typeof pd.recipient === 'string' && pd.recipient.trim() ? pd.recipient.trim() : undefined,
      transactionId:
        typeof pd.transactionId === 'string' && pd.transactionId.trim() ? pd.transactionId.trim() : undefined,
      dateTime: typeof pd.dateTime === 'string' && pd.dateTime.trim() ? pd.dateTime.trim() : undefined,
      paymentApp: typeof pd.paymentApp === 'string' && pd.paymentApp.trim() ? pd.paymentApp.trim() : undefined,
      statusText: typeof pd.statusText === 'string' && pd.statusText.trim() ? pd.statusText.trim() : undefined,
    };
    if (Object.values(cleaned).some(Boolean)) {
      paymentDetails = cleaned;
    }
  }

  return {
    riskLevel,
    riskScore,
    confidence,
    summary,
    observedSignals,
    psychologicalTactics,
    safeNextSteps,
    safeReplySuggestions,
    limitations,
    extractedTextFromVisual,
    paymentDetails,
  };
}

async function callGeminiAnalyzer(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  fileData?: { mimeType: string; base64: string };
  metricsOut?: Partial<AiCallMetrics>;
}): Promise<AiAnalysisPayload> {
  const startedAt = Date.now();
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.fileData) {
    parts.push({
      inlineData: {
        mimeType: params.fileData.mimeType,
        data: params.fileData.base64,
      },
    });
  }
  parts.push({ text: params.userPrompt });

  const response = await ai.models.generateContent({
    model: params.model,
    contents: { parts },
    config: {
      systemInstruction: params.systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          riskLevel: {
            type: Type.STRING,
            description:
              'One of: Low Risk, Medium Risk, High Risk, Critical Risk, Unable to Determine',
          },
          riskScore: {
            type: Type.NUMBER,
            nullable: true,
            description: '0 to 100 risk index, or null when riskLevel is Unable to Determine',
          },
          confidence: {
            type: Type.STRING,
            description: 'One of: Low, Moderate, High',
          },
          summary: {
            type: Type.STRING,
            description: '2-3 sentence evidence-based summary of the assessment.',
          },
          extractedTextFromVisual: {
            type: Type.STRING,
            nullable: true,
            description: 'Visible text transcribed from image or scanned PDF if applicable.',
          },
          paymentDetails: {
            type: Type.OBJECT,
            nullable: true,
            properties: {
              amount: { type: Type.STRING, nullable: true },
              recipient: { type: Type.STRING, nullable: true },
              transactionId: { type: Type.STRING, nullable: true },
              dateTime: { type: Type.STRING, nullable: true },
              paymentApp: { type: Type.STRING, nullable: true },
              statusText: { type: Type.STRING, nullable: true },
            },
          },
          observedSignals: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
                evidence: {
                  type: Type.STRING,
                  description:
                    'Exact quoted phrase, URL feature, or extracted value from the input supporting this finding.',
                },
                signalType: {
                  type: Type.STRING,
                  description: 'observed_evidence or ai_inference',
                },
                severity: { type: Type.STRING, description: 'info, warning, or danger' },
              },
              required: ['category', 'title', 'detail', 'evidence', 'signalType', 'severity'],
            },
          },
          psychologicalTactics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                tactic: {
                  type: Type.STRING,
                  description:
                    'E.g. Fear, Urgency, Fake Authority, Greed, Trust Manipulation, Social Pressure',
                },
                basis: { type: Type.STRING, description: 'observed or inferred' },
                explanation: { type: Type.STRING },
                quoteOrTrigger: { type: Type.STRING, nullable: true },
              },
              required: ['tactic', 'basis', 'explanation'],
            },
          },
          safeNextSteps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                priority: { type: Type.STRING, description: 'immediate, verify, or report' },
              },
              required: ['title', 'description', 'priority'],
            },
          },
          safeReplySuggestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          limitations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'riskLevel',
          'confidence',
          'summary',
          'observedSignals',
          'psychologicalTactics',
          'safeNextSteps',
          'safeReplySuggestions',
          'limitations',
        ],
      },
    },
  });

  if (params.metricsOut) {
    params.metricsOut.aiMs = Date.now() - startedAt;
    params.metricsOut.attempts = 1;
    params.metricsOut.streamed = false;
    params.metricsOut.promptTokens = response.usageMetadata?.promptTokenCount;
    params.metricsOut.completionTokens = response.usageMetadata?.candidatesTokenCount;
  }

  const rawText = (response.text || '{}').trim();
  const parsed = JSON.parse(rawText);
  return normalizeAiPayload(parsed);
}

function stripThinkingAndFences(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

function extractAdaptionText(data: Record<string, unknown>): string {
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const firstChoice = (choices[0] || {}) as {
    message?: { content?: string | null; reasoning_content?: string | null };
    text?: string;
    finish_reason?: string;
  };
  const msgContent = firstChoice.message?.content;
  if (typeof msgContent === 'string' && msgContent.trim()) {
    return msgContent.trim();
  }
  if (typeof firstChoice.text === 'string' && firstChoice.text.trim()) {
    return firstChoice.text.trim();
  }
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data.output)) {
    for (const item of data.output) {
      if (typeof item === 'object' && item !== null && Array.isArray((item as { content?: unknown[] }).content)) {
        for (const part of (item as { content: Array<{ text?: string }> }).content) {
          if (typeof part?.text === 'string' && part.text.trim()) {
            return part.text.trim();
          }
        }
      }
    }
  }
  return '';
}

type AdaptionSpeedMode = 'reasoning_none' | 'enable_thinking_false' | 'reasoning_low' | 'plain';

const ADAPTION_MODE_ORDER: AdaptionSpeedMode[] = [
  'reasoning_none',
  'enable_thinking_false',
  'reasoning_low',
  'plain',
];

let cachedAdaptionMode: AdaptionSpeedMode | null = null;

function buildAdaptionModeBody(
  baseBody: Record<string, unknown>,
  mode: AdaptionSpeedMode,
): Record<string, unknown> {
  if (mode === 'reasoning_none') {
    return { ...baseBody, reasoning_effort: 'none' };
  }
  if (mode === 'enable_thinking_false') {
    return { ...baseBody, enable_thinking: false };
  }
  if (mode === 'reasoning_low') {
    return { ...baseBody, reasoning_effort: 'low' };
  }
  return baseBody;
}

function hasLongReasoningTrace(data: Record<string, unknown>): boolean {
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const first = (choices[0] || {}) as {
    message?: { reasoning_content?: string | null; content?: string | null };
  };
  const rc = first.message?.reasoning_content;
  if (typeof rc === 'string' && rc.trim().length > 160) return true;
  const content = first.message?.content;
  if (typeof content === 'string' && /<think>[\s\S]{160,}<\/think>/i.test(content)) return true;
  const usage = data.usage as
    | { completion_tokens_details?: { reasoning_tokens?: number }; reasoning_tokens?: number }
    | undefined;
  const rt = usage?.completion_tokens_details?.reasoning_tokens ?? usage?.reasoning_tokens ?? 0;
  return rt > 40;
}

interface AdaptionUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  completion_tokens_details?: { reasoning_tokens?: number };
  reasoning_tokens?: number;
}

interface AdaptionCompletionResult {
  contentText: string;
  usedMode: AdaptionSpeedMode;
  elapsedMs: number;
  ttftMs?: number;
  usage: AdaptionUsage;
  finishReason: string;
  streamed: boolean;
}

async function consumeAdaptionSseStream(
  resp: Response,
  startedAt: number,
  onMilestone?: (message: string) => void,
  onTextDelta?: (accumulatedText: string) => void,
): Promise<{
  contentText: string;
  reasoningLen: number;
  ttftMs?: number;
  usage: AdaptionUsage;
  finishReason: string;
}> {
  if (!resp.body) {
    throw new Error('Adaption AI stream returned an empty response body.');
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let lineBuffer = '';
  let contentText = '';
  let reasoningLen = 0;
  let ttftMs: number | undefined;
  let usage: AdaptionUsage = {};
  let finishReason = 'unknown';
  let milestoneLevel = 0;

  const maybeEmitMilestone = (level: number, message: string) => {
    if (onMilestone && level > milestoneLevel) {
      milestoneLevel = level;
      onMilestone(message);
    }
  };

  const processDataLine = (payloadStr: string) => {
    const trimmed = payloadStr.trim();
    if (!trimmed || trimmed === '[DONE]') return;
    let chunk: Record<string, unknown>;
    try {
      chunk = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      return;
    }

    if (typeof chunk.usage === 'object' && chunk.usage !== null) {
      usage = chunk.usage as AdaptionUsage;
    }

    const choices = Array.isArray(chunk.choices) ? chunk.choices : [];
    const first = (choices[0] || {}) as {
      delta?: { content?: string | null; reasoning_content?: string | null };
      finish_reason?: string | null;
    };
    if (first.finish_reason) {
      finishReason = first.finish_reason;
    }
    const deltaReasoning = first.delta?.reasoning_content;
    if (typeof deltaReasoning === 'string' && deltaReasoning.length > 0) {
      reasoningLen += deltaReasoning.length;
    }
    const deltaContent = first.delta?.content;
    if (typeof deltaContent === 'string' && deltaContent.length > 0) {
      if (ttftMs === undefined) {
        ttftMs = Date.now() - startedAt;
        maybeEmitMilestone(1, 'AI engine streaming risk assessment...');
      }
      contentText += deltaContent;
      if (onTextDelta) {
        onTextDelta(stripThinkingAndFences(contentText));
      }

      if (milestoneLevel < 5 && /"(safeNextSteps|safeReplySuggestions)"/.test(contentText)) {
        maybeEmitMilestone(5, 'Generating threat-matched safe next steps...');
      } else if (milestoneLevel < 4 && /"psychologicalTactics"/.test(contentText)) {
        maybeEmitMilestone(4, 'AI analyzing manipulation & urgency tactics...');
      } else if (milestoneLevel < 3 && /"observedSignals"/.test(contentText)) {
        maybeEmitMilestone(3, 'AI extracting grounded evidence signals...');
      } else if (milestoneLevel < 2 && /"(summary|riskScore)"/.test(contentText)) {
        maybeEmitMilestone(2, 'AI calibrating severity & confidence...');
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    lineBuffer += decoder.decode(value, { stream: true });
    let newlineIdx = lineBuffer.indexOf('\n');
    while (newlineIdx !== -1) {
      const line = lineBuffer.slice(0, newlineIdx).trim();
      lineBuffer = lineBuffer.slice(newlineIdx + 1);
      if (line.startsWith('data:')) {
        processDataLine(line.slice(5));
      }
      newlineIdx = lineBuffer.indexOf('\n');
    }
  }

  const tail = decoder.decode();
  if (tail) lineBuffer += tail;
  for (const rawLine of lineBuffer.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('data:')) {
      processDataLine(line.slice(5));
    }
  }

  return { contentText, reasoningLen, ttftMs, usage, finishReason };
}

async function requestAdaptionCompletion(params: {
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  responseFormatJson?: boolean;
  stream?: boolean;
  onMilestone?: (message: string) => void;
  onTextDelta?: (accumulatedText: string) => void;
}): Promise<AdaptionCompletionResult> {
  const isReasoningModel = /qwen3|deepseek-r1|o1|o3|thinking/i.test(params.model);
  const startIdx = isReasoningModel
    ? Math.max(0, cachedAdaptionMode ? ADAPTION_MODE_ORDER.indexOf(cachedAdaptionMode) : 0)
    : ADAPTION_MODE_ORDER.indexOf('plain');

  const executeFetch = async (
    mode: AdaptionSpeedMode,
    includeResponseFormat: boolean,
    useStream: boolean,
    includeStreamUsage: boolean,
  ): Promise<
    | {
        ok: boolean;
        status: number;
        contentType: string;
        rawBody?: string;
        streamedResult?: Awaited<ReturnType<typeof consumeAdaptionSseStream>>;
        elapsedMs: number;
      }
  > => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), params.timeoutMs);
    const baseBody: Record<string, unknown> = {
      model: params.model,
      messages: params.messages,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
    };
    if (includeResponseFormat) {
      baseBody.response_format = { type: 'json_object' };
    }
    if (useStream) {
      baseBody.stream = true;
      if (includeStreamUsage) {
        baseBody.stream_options = { include_usage: true };
      }
    }
    const body = buildAdaptionModeBody(baseBody, mode);

    const startedAt = Date.now();
    try {
      const resp = await fetch('https://api.prod.adaptionlabs.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: useStream ? 'text/event-stream, application/json' : 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();

      if (resp.ok && useStream && contentType.includes('text/event-stream')) {
        const streamedResult = await consumeAdaptionSseStream(
          resp,
          startedAt,
          params.onMilestone,
          params.onTextDelta,
        );
        return {
          ok: true,
          status: resp.status,
          contentType,
          streamedResult,
          elapsedMs: Date.now() - startedAt,
        };
      }

      const rawBody = await resp.text();
      return {
        ok: resp.ok,
        status: resp.status,
        contentType,
        rawBody,
        elapsedMs: Date.now() - startedAt,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(
          `Adaption AI request timed out after ${Math.round(params.timeoutMs / 1000)} seconds. The AI provider may be temporarily busy—please retry.`,
        );
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  };

  let attemptResult: Awaited<ReturnType<typeof executeFetch>> | null = null;
  let usedMode: AdaptionSpeedMode = ADAPTION_MODE_ORDER[startIdx];
  let useResponseFormat = Boolean(params.responseFormatJson);
  const useStream = Boolean(params.stream);
  let useStreamOptions = useStream;

  for (let idx = startIdx; idx < ADAPTION_MODE_ORDER.length; idx += 1) {
    usedMode = ADAPTION_MODE_ORDER[idx];
    let res = await executeFetch(usedMode, useResponseFormat, useStream, useStreamOptions);
    if ((res.status === 400 || res.status === 422) && useStreamOptions) {
      useStreamOptions = false;
      res = await executeFetch(usedMode, useResponseFormat, useStream, false);
    }
    if ((res.status === 400 || res.status === 422) && useResponseFormat) {
      useResponseFormat = false;
      res = await executeFetch(usedMode, false, useStream, useStreamOptions);
    }
    if ((res.status === 400 || res.status === 422) && idx < ADAPTION_MODE_ORDER.length - 1) {
      continue;
    }
    attemptResult = res;
    break;
  }

  if (!attemptResult) {
    throw new Error('Adaption AI request failed before receiving a response.');
  }

  if (!attemptResult.ok) {
    throw new Error(
      `Adaption AI API error (${attemptResult.status}): ${(attemptResult.rawBody || '').replace(/<[^>]+>/g, ' ').trim().slice(0, 220)}`,
    );
  }

  if (attemptResult.streamedResult) {
    const sr = attemptResult.streamedResult;
    if (isReasoningModel) {
      const rt = sr.usage.completion_tokens_details?.reasoning_tokens ?? sr.usage.reasoning_tokens ?? 0;
      const stillThinkingLong =
        usedMode !== 'plain' && (sr.reasoningLen > 160 || rt > 40 || attemptResult.elapsedMs > 15000);
      if (stillThinkingLong) {
        const nextIdx = ADAPTION_MODE_ORDER.indexOf(usedMode) + 1;
        cachedAdaptionMode =
          nextIdx < ADAPTION_MODE_ORDER.length ? ADAPTION_MODE_ORDER[nextIdx] : 'plain';
      } else {
        cachedAdaptionMode = usedMode;
      }
    }
    return {
      contentText: sr.contentText.trim(),
      usedMode,
      elapsedMs: attemptResult.elapsedMs,
      ttftMs: sr.ttftMs,
      usage: sr.usage,
      finishReason: sr.finishReason,
      streamed: true,
    };
  }

  if (!attemptResult.contentType.includes('application/json')) {
    throw new Error(
      `Adaption AI returned an unexpected non-JSON response (${attemptResult.contentType || 'unknown'}).`,
    );
  }

  const parsed = JSON.parse(attemptResult.rawBody || '{}') as Record<string, unknown>;

  if (isReasoningModel) {
    const stillThinkingLong =
      usedMode !== 'plain' && (hasLongReasoningTrace(parsed) || attemptResult.elapsedMs > 15000);
    if (stillThinkingLong) {
      const nextIdx = ADAPTION_MODE_ORDER.indexOf(usedMode) + 1;
      cachedAdaptionMode =
        nextIdx < ADAPTION_MODE_ORDER.length ? ADAPTION_MODE_ORDER[nextIdx] : 'plain';
    } else {
      cachedAdaptionMode = usedMode;
    }
  }

  const usage = (typeof parsed.usage === 'object' && parsed.usage !== null
    ? parsed.usage
    : {}) as AdaptionUsage;
  const firstChoice = Array.isArray(parsed.choices)
    ? (parsed.choices[0] as { finish_reason?: string } | undefined)
    : undefined;

  return {
    contentText: extractAdaptionText(parsed),
    usedMode,
    elapsedMs: attemptResult.elapsedMs,
    usage,
    finishReason: firstChoice?.finish_reason || 'unknown',
    streamed: false,
  };
}

function parseModelJsonObject(cleanedText: string): unknown {
  const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Adaption AI response did not contain a valid JSON analysis object.');
  }

  const candidate = jsonMatch[0];
  try {
    return JSON.parse(candidate);
  } catch {
    // Attempt conservative repair for trailing commas before closing brackets/braces
    const repaired = candidate.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(repaired);
  }
}

async function callAdaptionAnalyzer(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  metricsOut?: Partial<AiCallMetrics>;
  onProgress?: (message: string) => void;
}): Promise<AiAnalysisPayload> {
  const apiKey = process.env.ADAPTION_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('ADAPTION_API_KEY is not configured');
  }

  const schemaGuide = `Minified JSON keys:
- riskLevel: "Low Risk"|"Medium Risk"|"High Risk"|"Critical Risk"|"Unable to Determine"
- riskScore: 0-100|null
- confidence: "Low"|"Moderate"|"High"
- summary: string (2 concise evidence-grounded sentences; never "confirmed phishing")
- observedSignals: [{category,title,detail,evidence,signalType:"observed_evidence"|"ai_inference",severity:"info"|"warning"|"danger"}] (max 2-3 new contextual findings; exact quote in evidence)
- psychologicalTactics: [{tactic,basis:"observed"|"inferred",explanation,quoteOrTrigger?}] (max 2-3; [] if none)
- safeNextSteps: [{title,description,priority:"immediate"|"verify"|"report"}] (2-3 threat-matched steps)
- safeReplySuggestions: string[] (0-2 short items; [] for URLs)
- limitations: string[] (1 concise item)`;

  const userContent = /qwen3/i.test(params.model)
    ? `${params.userPrompt}\n/no_think`
    : params.userPrompt;

  const startedAt = Date.now();
  let lastParseError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt === 1 && params.onProgress) {
      params.onProgress('Refining structured JSON analysis...');
    }
    const result = await requestAdaptionCompletion({
      apiKey,
      model: params.model,
      messages: [
        { role: 'system', content: `${params.systemInstruction}\n\n${schemaGuide}` },
        { role: 'user', content: userContent },
      ],
      temperature: attempt === 0 ? 0.2 : 0.05,
      maxTokens: attempt === 0 ? 1800 : 3200,
      timeoutMs: 55000,
      responseFormatJson: true,
      stream: true,
      onMilestone: params.onProgress,
    });

    const { contentText, usedMode, usage, ttftMs, finishReason, streamed } = result;

    if (params.metricsOut) {
      params.metricsOut.mode = usedMode;
      params.metricsOut.aiMs = Date.now() - startedAt;
      params.metricsOut.ttftMs = ttftMs;
      params.metricsOut.attempts = attempt + 1;
      params.metricsOut.streamed = streamed;
      params.metricsOut.promptTokens = usage.prompt_tokens;
      params.metricsOut.completionTokens = usage.completion_tokens;
      params.metricsOut.reasoningTokens =
        usage.completion_tokens_details?.reasoning_tokens ?? usage.reasoning_tokens;
    }

    const cleanedText = stripThinkingAndFences(contentText);

    if (!cleanedText) {
      lastParseError = new Error(
        `Adaption AI returned empty content (finish_reason: ${finishReason}). Please retry or verify the selected model.`,
      );
      continue;
    }

    try {
      const parsed = parseModelJsonObject(cleanedText);
      return normalizeAiPayload(parsed);
    } catch (err) {
      lastParseError = err instanceof Error ? err : new Error('Invalid JSON from AI analyzer');
    }
  }

  throw lastParseError || new Error('Adaption AI returned invalid JSON output.');
}

export async function runAiContextualAnalysis(params: {
  provider: 'adaption' | 'gemini';
  model: string;
  contentType: ScanContentType;
  textContent: string;
  qrPayload?: string;
  urlInspection?: UrlInspectionResult;
  deterministicSignals: DetectedSignal[];
  fileName?: string;
  fileData?: { mimeType: string; base64: string };
  metricsOut?: Partial<AiCallMetrics>;
  onProgress?: (message: string) => void;
}): Promise<AiAnalysisPayload> {
  const systemInstruction = buildSystemInstruction(params.contentType);
  const userPrompt = buildUserPrompt({
    contentType: params.contentType,
    textContent: params.textContent,
    qrPayload: params.qrPayload,
    urlInspection: params.urlInspection,
    deterministicSignals: params.deterministicSignals,
    fileName: params.fileName,
  });

  if (params.metricsOut) {
    params.metricsOut.provider = params.provider;
    params.metricsOut.model = params.model;
  }

  if (params.provider === 'adaption') {
    return callAdaptionAnalyzer({
      model: params.model,
      systemInstruction,
      userPrompt,
      metricsOut: params.metricsOut,
      onProgress: params.onProgress,
    });
  }

  if (params.onProgress) {
    params.onProgress('Running multimodal AI visual & contextual analysis...');
  }
  return callGeminiAnalyzer({
    model: params.model,
    systemInstruction,
    userPrompt,
    fileData: params.fileData,
    metricsOut: params.metricsOut,
  });
}

export async function runAssistantChat(params: {
  preferredEngine: PreferredAiEngine;
  language: 'en' | 'hi';
  scanContext?: ScanRecord | null;
  history: AssistantMessage[];
  userMessage: string;
  onToken?: (partialReply: string) => void;
}): Promise<{ reply: string; provider: 'adaption' | 'gemini'; model: string }> {
  const resolved = resolveAiProvider(params.preferredEngine, false);
  if ('error' in resolved) {
    throw new Error(resolved.error);
  }

  const langRule =
    params.language === 'hi'
      ? 'Respond in clear, simple, everyday Hindi (Devanagari script), keeping technical terms like OTP, UPI, URL, HTTPS, and 1930 easy to understand.'
      : 'Respond in clear, plain, helpful English.';

  const compactContext = params.scanContext
    ? JSON.stringify({
        type: params.scanContext.contentType,
        risk: params.scanContext.riskLevel,
        score: params.scanContext.riskScore,
        confidence: params.scanContext.confidence,
        summary: params.scanContext.summary,
        signals: params.scanContext.signals.map((s) => ({
          source: s.source,
          sev: s.severity,
          title: s.title,
          ...(s.evidence ? { evidence: s.evidence } : {}),
        })),
        tactics: params.scanContext.psychologicalTactics.map((t) => ({
          tactic: t.tactic,
          basis: t.basis,
          ...(t.quoteOrTrigger ? { quote: t.quoteOrTrigger } : {}),
        })),
        ...(params.scanContext.urlInspection
          ? {
              url: {
                normalized: params.scanContext.urlInspection.normalizedUrl,
                https: params.scanContext.urlInspection.isHttps,
                redirectsChecked: params.scanContext.urlInspection.redirectsChecked,
                ...(params.scanContext.urlInspection.lookalikeTarget
                  ? { lookalike: params.scanContext.urlInspection.lookalikeTarget }
                  : {}),
                ...(params.scanContext.urlInspection.limitationNote
                  ? { limitation: params.scanContext.urlInspection.limitationNote }
                  : {}),
              },
            }
          : {}),
        ...(params.scanContext.paymentDetails
          ? { payment: params.scanContext.paymentDetails }
          : {}),
        steps: params.scanContext.safeNextSteps.map((st) => `${st.title}: ${st.description}`),
        limitations: params.scanContext.limitations,
      })
    : null;

  const contextBlock = compactContext
    ? `REPORT_CONTEXT:\n${compactContext}`
    : 'No scan selected; answer general digital safety questions concisely.';

  const systemInstruction = `You are TruthLens AI Assistant, a calm digital safety co-pilot.
${langRule}
RULES:
- Answer strictly from REPORT_CONTEXT below and general safety practices. Never claim external checks, WHOIS, or live page inspection not present in REPORT_CONTEXT.
- Clearly distinguish Verified/Observed Evidence (observed_evidence / deterministic) from AI Inference (ai_inference) and Unverified Info (unverified).
- Never claim a link, sender, or message is "confirmed phishing/scam/fraud" from pattern indicators alone.
- Explain technical findings in simple language, explain how to safely verify the sender/site/payment, and recommend practical next steps (for Indian financial threats mention official bank/UPI app check, 1930, and cybercrime.gov.in).
- Keep replies concise and scannable (under 150 words unless deeper detail is requested).

${contextBlock}`;

  if (resolved.provider === 'adaption') {
    const apiKey = process.env.ADAPTION_API_KEY?.trim() || '';
    const recentMsgs = params.history.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));
    const userMsgContent = /qwen3/i.test(resolved.model)
      ? `${params.userMessage}\n/no_think`
      : params.userMessage;

    const { contentText } = await requestAdaptionCompletion({
      apiKey,
      model: resolved.model,
      messages: [
        { role: 'system', content: systemInstruction },
        ...recentMsgs,
        { role: 'user', content: userMsgContent },
      ],
      temperature: 0.25,
      maxTokens: 700,
      timeoutMs: 35000,
      stream: Boolean(params.onToken),
      onTextDelta: params.onToken,
    });

    const reply = stripThinkingAndFences(contentText);
    if (!reply) throw new Error('Empty response from Adaption AI Assistant');
    return { reply, provider: resolved.provider, model: resolved.model };
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const conversationText = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const prompt = conversationText
    ? `${conversationText}\nUser: ${params.userMessage}`
    : params.userMessage;

  const response = await ai.models.generateContent({
    model: resolved.model,
    contents: prompt,
    config: {
      systemInstruction,
    },
  });

  const reply = response.text?.trim();
  if (!reply) throw new Error('Empty response from Gemini AI');
  return { reply, provider: resolved.provider, model: resolved.model };
}
