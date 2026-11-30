export type ScanContentType =
  | 'message'
  | 'email'
  | 'url'
  | 'qr'
  | 'payment_image'
  | 'document';

export type RiskLevel =
  | 'Low Risk'
  | 'Medium Risk'
  | 'High Risk'
  | 'Critical Risk'
  | 'Unable to Determine';

export type ConfidenceLevel = 'Low' | 'Moderate' | 'High';

export type PreferredAiEngine = 'auto' | 'gemini' | 'adaption';

export type SignalSource =
  | 'observed_evidence'
  | 'deterministic'
  | 'ai_observed'
  | 'ai_inference'
  | 'unverified';

export interface DetectedSignal {
  id: string;
  category: string;
  title: string;
  detail: string;
  evidence?: string;
  severity: 'info' | 'warning' | 'danger';
  source: SignalSource;
}

export interface PsychologicalTactic {
  tactic: string;
  basis: 'observed' | 'inferred';
  explanation: string;
  quoteOrTrigger?: string;
}

export interface SafeStep {
  title: string;
  description: string;
  priority: 'immediate' | 'verify' | 'report';
}

export interface ExtractedPaymentDetails {
  amount?: string;
  recipient?: string;
  transactionId?: string;
  dateTime?: string;
  paymentApp?: string;
  statusText?: string;
}

export interface UrlInspectionResult {
  normalizedUrl: string;
  hostname: string;
  protocol: string;
  isHttps: boolean;
  redirectsChecked: boolean;
  finalUrl?: string;
  redirectChain: string[];
  heuristicFlags: string[];
  lookalikeTarget?: string;
  limitationNote?: string;
}

export interface ScanRecord {
  id: string;
  createdAt: string;
  contentType: ScanContentType;
  inputPreview: string;
  fileName?: string;
  fileSize?: number;
  extractedText?: string;
  qrPayload?: string;
  urlInspection?: UrlInspectionResult;
  paymentDetails?: ExtractedPaymentDetails;
  riskLevel: RiskLevel;
  riskScore: number | null;
  confidence: ConfidenceLevel;
  summary: string;
  signals: DetectedSignal[];
  psychologicalTactics: PsychologicalTactic[];
  safeNextSteps: SafeStep[];
  safeReplySuggestions: string[];
  limitations: string[];
  aiEngine: {
    provider: 'adaption' | 'gemini';
    model: string;
  };
}

export interface ScanStats {
  totalScans: number;
  highOrCriticalCount: number;
  mediumCount: number;
  lowCount: number;
  unableCount: number;
  byContentType: Record<ScanContentType, number>;
  lastScanAt: string | null;
}

export interface UserSettings {
  displayName: string;
  assistantLanguage: 'en' | 'hi';
  preferredEngine: PreferredAiEngine;
}

export interface ConfigStatus {
  geminiConfigured: boolean;
  adaptionConfigured: boolean;
  adaptionModel: string;
  geminiModel: string;
  anyAiConfigured: boolean;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}
