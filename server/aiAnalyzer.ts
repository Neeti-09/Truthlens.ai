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

const VALID_RISK_LEVELS: RiskLevel[] = [
  'Low Risk',
  'Medium Risk',
  'High Risk',
  'Critical Risk',
  'Unable to Determine',
];

const VALID_CONFIDENCE: ConfidenceLevel[] = ['Low', 'Moderate', 'High'];

function buildSystemInstruction(contentType: ScanContentType): string {
  const typeRules: string[] = [];
  if (contentType === 'payment_image') {
    typeRules.push(
      '- Extract visible transaction details (amount, recipient, transactionId, dateTime, paymentApp, statusText) when legible.',
      '- NEVER claim a payment is definitively genuine or definitively fake based solely on screenshot appearance.',
      '- Always include a safeNextStep telling the user to verify settlement directly inside their official bank or UPI app.',
    );
  } else if (contentType === 'url' || contentType === 'qr') {
    typeRules.push(
      '- Never treat HTTPS alone as proof that a site is safe.',
      '- Base URL findings strictly on the normalized URL, redirect chain (only if redirectsChecked is true), and heuristic flags provided; leave safeReplySuggestions as [].',
    );
  } else if (contentType === 'document') {
    typeRules.push(
      '- Do not label a named company fraudulent without strong direct evidence inside the submitted material; focus on observable red flags (upfront fees, unverified domains, salary anomalies, pressure tactics).',
      '- Provide concise, polite, firm safeReplySuggestions when applicable.',
    );
  } else {
    typeRules.push(
      '- Provide 1-3 concise, polite, firm safeReplySuggestions tailored to the specific message (or [] if none apply).',
    );
  }

  return `You are TruthLens AI, an evidence-based digital safety and scam-analysis engine.
Core principle: "Don't just detect the threat. Explain the trap. Help users avoid it."

STRICT EVIDENCE & INTEGRITY RULES:
1. GROUNDING ONLY: Every signal MUST include an exact "evidence" field quoting a verbatim phrase, exact URL component, or extracted value from the submitted input or urlInspection data. Never invent external WHOIS records, domain registration dates, blacklist hits, redirect hops, OTP requests, or webpage content you did not observe.
2. NO UNSUPPORTED CLAIMS: Never claim OTP harvesting, PIN/CVV theft, credential theft, or any specific action unless the submitted content explicitly contains words or instructions supporting that action.
3. NO ABSOLUTE LABELS: Never label any message or website "confirmed phishing", "confirmed scam", "proven fraud", or "definitely malicious" based on pattern analysis alone. Describe them accurately as "high-probability suspected phishing indicators", "strong impersonation indicators", or "suspicious patterns".
4. OBSERVATION VS INFERENCE: Tag each signal with signalType: "observed_evidence" (verbatim text/URL/visual facts directly present in input) or "ai_inference" (contextual risk/intent interpretation grounded in that cited evidence). In psychologicalTactics, set basis: "observed" ONLY when quoting an exact phrase in quoteOrTrigger, and "inferred" for broader framing.
5. CALIBRATED RISK SCORE VS SEPARATE CONFIDENCE:
   - riskLevel & riskScore (0-100) measure severity of indicators present: Low Risk (0-24), Medium Risk (25-54), High Risk (55-79), Critical Risk (80-100), or Unable to Determine (null).
   - confidence ("Low" | "Moderate" | "High") is SEPARATE from riskScore and measures how complete/verifiable the evidence is. If a URL redirect check was skipped/unreachable (redirectsChecked: false), live webpage content wasn't inspected, or key metadata is missing, lower confidence (typically "Moderate" or "Low") even when riskScore is high.
6. THREAT-MATCHED ACTIONS: Safe next steps must match the actual detected threat (e.g., do not suggest reporting to fraud helplines for benign Low Risk links; for Indian financial/KYC/UPI threats, mention verifying directly via official bank/app channels and reporting to cybercrime.gov.in / 1930 if someone interacted or lost funds).
7. EXPLICIT LIMITATIONS: If redirectsChecked is false or host was unreachable, explicitly note that limitation.
${typeRules.join('\n')}
Content type: "${contentType}". Return strictly valid JSON matching the schema.`;
}

function buildUserPrompt(params: {
  contentType: ScanContentType;
  textContent: string;
  qrPayload?: string;
  urlInspection?: UrlInspectionResult;
  deterministicSignals: DetectedSignal[];
  fileName?: string;
}): string {
  const compactUrlInspection = params.urlInspection
    ? {
        normalizedUrl: params.urlInspection.normalizedUrl,
        hostname: params.urlInspection.hostname,
        isHttps: params.urlInspection.isHttps,
        redirectsChecked: params.urlInspection.redirectsChecked,
        finalUrl: params.urlInspection.finalUrl || null,
        redirectChain: params.urlInspection.redirectChain,
        heuristicFlags: params.urlInspection.heuristicFlags,
        lookalikeTarget: params.urlInspection.lookalikeTarget || null,
        limitationNote: params.urlInspection.limitationNote || null,
      }
    : null;

  return JSON.stringify({
    contentType: params.contentType,
    fileName: params.fileName || null,
    submittedTextOrExtractedText: params.textContent.slice(0, 12000) || '(none)',
    decodedQrPayload: params.qrPayload || null,
    urlInspection: compactUrlInspection,
    deterministicFindingsSummary: params.deterministicSignals.map((s) => ({
      source: s.source,
      category: s.category,
      title: s.title,
      evidence: s.evidence || null,
      severity: s.severity,
    })),
  });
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
}): Promise<AiAnalysisPayload> {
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

type AdaptionSpeedMode = 'enable_thinking_false' | 'reasoning_none' | 'reasoning_low' | 'plain';

const ADAPTION_MODE_ORDER: AdaptionSpeedMode[] = [
  'enable_thinking_false',
  'reasoning_none',
  'reasoning_low',
  'plain',
];

let cachedAdaptionMode: AdaptionSpeedMode | null = null;

function buildAdaptionModeBody(
  baseBody: Record<string, unknown>,
  mode: AdaptionSpeedMode,
): Record<string, unknown> {
  if (mode === 'enable_thinking_false') {
    return { ...baseBody, enable_thinking: false };
  }
  if (mode === 'reasoning_none') {
    return { ...baseBody, reasoning_effort: 'none' };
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
  return false;
}

async function requestAdaptionCompletion(params: {
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  responseFormatJson?: boolean;
}): Promise<Record<string, unknown>> {
  const isReasoningModel = /qwen3|deepseek-r1|o1|o3|thinking/i.test(params.model);
  const startIdx = isReasoningModel
    ? Math.max(0, cachedAdaptionMode ? ADAPTION_MODE_ORDER.indexOf(cachedAdaptionMode) : 0)
    : ADAPTION_MODE_ORDER.indexOf('plain');

  const executeFetch = async (mode: AdaptionSpeedMode, includeResponseFormat: boolean) => {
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
    const body = buildAdaptionModeBody(baseBody, mode);

    const startedAt = Date.now();
    try {
      const resp = await fetch('https://api.prod.adaptionlabs.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const respContentType = (resp.headers.get('content-type') || '').toLowerCase();
      const rawBody = await resp.text();
      return { resp, respContentType, rawBody, elapsedMs: Date.now() - startedAt };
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

  for (let idx = startIdx; idx < ADAPTION_MODE_ORDER.length; idx += 1) {
    usedMode = ADAPTION_MODE_ORDER[idx];
    let res = await executeFetch(usedMode, useResponseFormat);
    if ((res.resp.status === 400 || res.resp.status === 422) && useResponseFormat) {
      // Retry same mode without response_format in case upstream doesn't support it
      useResponseFormat = false;
      res = await executeFetch(usedMode, false);
    }
    if ((res.resp.status === 400 || res.resp.status === 422) && idx < ADAPTION_MODE_ORDER.length - 1) {
      // Upstream rejected this optional parameter; immediately try the next compatible mode
      continue;
    }
    attemptResult = res;
    break;
  }

  if (!attemptResult) {
    throw new Error('Adaption AI request failed before receiving a response.');
  }

  if (!attemptResult.resp.ok) {
    throw new Error(
      `Adaption AI API error (${attemptResult.resp.status}): ${attemptResult.rawBody.replace(/<[^>]+>/g, ' ').trim().slice(0, 220)}`,
    );
  }

  if (!attemptResult.respContentType.includes('application/json')) {
    throw new Error(
      `Adaption AI returned an unexpected non-JSON response (${attemptResult.respContentType || 'unknown'}).`,
    );
  }

  const parsed = JSON.parse(attemptResult.rawBody) as Record<string, unknown>;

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

  return parsed;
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
}): Promise<AiAnalysisPayload> {
  const apiKey = process.env.ADAPTION_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('ADAPTION_API_KEY is not configured');
  }

  const schemaGuide = `Respond ONLY with a single valid JSON object (no markdown fences, no commentary) containing keys:
- riskLevel: "Low Risk" | "Medium Risk" | "High Risk" | "Critical Risk" | "Unable to Determine"
- riskScore: number (0-100) or null
- confidence: "Low" | "Moderate" | "High" (calibrated separately from riskScore based on evidence completeness)
- summary: string (2-3 accurate, non-absolute sentences citing visible indicators; never write "confirmed phishing")
- observedSignals: Array<{ category: string, title: string, detail: string, evidence: string, signalType: "observed_evidence" | "ai_inference", severity: "info" | "warning" | "danger" }> (max 4 items; every item MUST cite an exact quote/URL feature/extracted value in evidence)
- psychologicalTactics: Array<{ tactic: string, basis: "observed" | "inferred", explanation: string, quoteOrTrigger?: string }> (max 4 items; [] if none)
- safeNextSteps: Array<{ title: string, description: string, priority: "immediate" | "verify" | "report" }> (2-4 threat-matched steps)
- safeReplySuggestions: string[] (0-2 short items; [] for URLs)
- limitations: string[] (1-3 honest items)`;

  const userContent = /qwen3/i.test(params.model)
    ? `${params.userPrompt}\n/no_think`
    : params.userPrompt;

  let lastParseError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const data = await requestAdaptionCompletion({
      apiKey,
      model: params.model,
      messages: [
        { role: 'system', content: `${params.systemInstruction}\n\n${schemaGuide}` },
        { role: 'user', content: userContent },
      ],
      temperature: attempt === 0 ? 0.2 : 0.05,
      maxTokens: 6000,
      timeoutMs: 55000,
      responseFormatJson: true,
    });

    const rawContentText = extractAdaptionText(data);
    const cleanedText = stripThinkingAndFences(rawContentText);

    if (!cleanedText) {
      const firstChoice = Array.isArray(data.choices)
        ? (data.choices[0] as { finish_reason?: string } | undefined)
        : undefined;
      lastParseError = new Error(
        `Adaption AI returned empty content (finish_reason: ${firstChoice?.finish_reason || 'unknown'}). Please retry or verify the selected model.`,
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

  if (params.provider === 'adaption') {
    return callAdaptionAnalyzer({
      model: params.model,
      systemInstruction,
      userPrompt,
    });
  }

  return callGeminiAnalyzer({
    model: params.model,
    systemInstruction,
    userPrompt,
    fileData: params.fileData,
  });
}

export async function runAssistantChat(params: {
  preferredEngine: PreferredAiEngine;
  language: 'en' | 'hi';
  scanContext?: ScanRecord | null;
  history: AssistantMessage[];
  userMessage: string;
}): Promise<{ reply: string; provider: 'adaption' | 'gemini'; model: string }> {
  const resolved = resolveAiProvider(params.preferredEngine, false);
  if ('error' in resolved) {
    throw new Error(resolved.error);
  }

  const langRule =
    params.language === 'hi'
      ? 'Respond in clear, simple, everyday Hindi (Devanagari script), keeping technical terms like OTP, UPI, URL, HTTPS, and 1930 easy to understand.'
      : 'Respond in clear, plain, helpful English.';

  const contextBlock = params.scanContext
    ? `ACTIVE SCAN REPORT CONTEXT:
- Content Type: ${params.scanContext.contentType}
- Risk Level: ${params.scanContext.riskLevel} (Score: ${params.scanContext.riskScore ?? 'N/A'}, Confidence: ${params.scanContext.confidence})
- Summary: ${params.scanContext.summary}
- Signals Found: ${JSON.stringify(params.scanContext.signals)}
- Psychological Tactics: ${JSON.stringify(params.scanContext.psychologicalTactics)}
- URL Inspection: ${JSON.stringify(params.scanContext.urlInspection || null)}
- Payment Details: ${JSON.stringify(params.scanContext.paymentDetails || null)}
- Safe Next Steps: ${JSON.stringify(params.scanContext.safeNextSteps)}
- Limitations: ${JSON.stringify(params.scanContext.limitations)}`
    : 'No specific scan is currently selected; answer general digital safety and scam-prevention questions accurately.';

  const systemInstruction = `You are TruthLens AI Assistant, a friendly, calm digital safety co-pilot.
${langRule}
STRICT EVIDENCE RULES:
- Base your answer ONLY on the active scan context provided below and general digital safety best practices.
- Never claim to have checked external databases, bank records, or opened links that are not in the scan context.
- If the user asks about payment screenshot authenticity, remind them to check their official bank or UPI app directly.
- If reporting Indian financial fraud is relevant, mention cybercrime.gov.in and helpline 1930 clearly.
- Keep responses well-structured, concise, and actionable (under 220 words unless user asks for deep detail).

${contextBlock}`;

  if (resolved.provider === 'adaption') {
    const apiKey = process.env.ADAPTION_API_KEY?.trim() || '';
    const recentMsgs = params.history.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));
    const userMsgContent = /qwen3/i.test(resolved.model)
      ? `${params.userMessage}\n/no_think`
      : params.userMessage;

    const data = await requestAdaptionCompletion({
      apiKey,
      model: resolved.model,
      messages: [
        { role: 'system', content: systemInstruction },
        ...recentMsgs,
        { role: 'user', content: userMsgContent },
      ],
      temperature: 0.3,
      maxTokens: 2400,
      timeoutMs: 40000,
    });

    const reply = stripThinkingAndFences(extractAdaptionText(data));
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
