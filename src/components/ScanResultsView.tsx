import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  BrainCircuit,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Info,
  Lock,
  MessageSquareQuote,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ScanRecord, SignalSource } from '../types/scan';
import { CONTENT_TYPE_META, formatScanDate, getRiskAppearance } from '../lib/riskHelpers';

function formatSignalSourceLabel(source: SignalSource): string {
  switch (source) {
    case 'observed_evidence':
    case 'ai_observed':
      return 'Directly Observed Evidence';
    case 'deterministic':
      return 'Deterministic Heuristic';
    case 'ai_inference':
      return 'AI Inference';
    case 'unverified':
      return 'Unverified Information';
    default:
      return 'Observed Signal';
  }
}

interface ScanResultsViewProps {
  scan: ScanRecord;
  onScanAgain: () => void;
  onAskAssistant: (scan: ScanRecord) => void;
}

function buildPlainTextReport(scan: ScanRecord): string {
  const lines: string[] = [
    'TRUTHLENS AI — EVIDENCE-BASED SAFETY REPORT',
    `Scan ID: ${scan.id}`,
    `Date: ${new Date(scan.createdAt).toLocaleString()}`,
    `Content Type: ${CONTENT_TYPE_META[scan.contentType]?.label || scan.contentType}`,
    `Risk Level: ${scan.riskLevel}${scan.riskScore !== null ? ` (${scan.riskScore}/100)` : ''}`,
    `Confidence: ${scan.confidence}`,
    `AI Engine: ${scan.aiEngine.provider.toUpperCase()} (${scan.aiEngine.model})`,
    '',
    'SUMMARY:',
    scan.summary,
    '',
    'DETECTED SIGNALS & EVIDENCE:',
    ...scan.signals.map((s, i) => {
      const ev = s.evidence ? ` [Evidence: ${s.evidence}]` : '';
      return `${i + 1}. [${s.severity.toUpperCase()} | ${formatSignalSourceLabel(s.source)}] ${s.title}: ${s.detail}${ev}`;
    }),
    '',
    "WHY IT'S A TRAP (PSYCHOLOGICAL TACTICS):",
    ...(scan.psychologicalTactics.length > 0
      ? scan.psychologicalTactics.map(
          (t, i) => `${i + 1}. ${t.tactic} (${t.basis}): ${t.explanation}`,
        )
      : ['None strongly identified from submitted content.']),
    '',
    'SAFE NEXT STEPS:',
    ...scan.safeNextSteps.map((st, i) => `${i + 1}. ${st.title} — ${st.description}`),
    '',
    'IMPORTANT LIMITATIONS:',
    ...scan.limitations.map((l) => `- ${l}`),
  ];
  return lines.join('\n');
}

export function ScanResultsView({
  scan,
  onScanAgain,
  onAskAssistant,
}: ScanResultsViewProps) {
  const [copiedReport, setCopiedReport] = useState(false);
  const [copiedReplyIndex, setCopiedReplyIndex] = useState<number | null>(null);

  const risk = getRiskAppearance(scan.riskLevel);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - risk.gaugeFraction);

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextReport(scan));
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // Clipboard fallback ignored gracefully
    }
  };

  const handleDownloadReport = (format: 'txt' | 'json') => {
    const content =
      format === 'json' ? JSON.stringify(scan, null, 2) : buildPlainTextReport(scan);
    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `truthlens-report-${scan.id.slice(0, 8)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyReply = async (reply: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(reply);
      setCopiedReplyIndex(idx);
      window.setTimeout(() => setCopiedReplyIndex(null), 1800);
    } catch {
      // ignore
    }
  };

  const RiskIcon =
    scan.riskLevel === 'Low Risk'
      ? ShieldCheck
      : scan.riskLevel === 'Unable to Determine'
        ? Info
        : ShieldAlert;

  return (
    <div className="space-y-8">
      {/* Top Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#383838] pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#AAA9A6] mb-1.5">
            <span className="text-[#FF9A4D] font-medium">
              {CONTENT_TYPE_META[scan.contentType]?.label || scan.contentType}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{formatScanDate(scan.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              Engine: {scan.aiEngine.provider} ({scan.aiEngine.model})
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F0E8]">
            Fraud Evidence Report
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center gap-2 rounded-xl border border-[#383838] bg-[#202020] px-3.5 py-2 text-xs font-medium text-[#F4F0E8] hover:border-[#FF762E]/60 transition-colors cursor-pointer"
          >
            {copiedReport ? <Check className="h-3.5 w-3.5 text-[#63DDA0]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedReport ? 'Copied' : 'Copy Report'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadReport('txt')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#383838] bg-[#202020] px-3.5 py-2 text-xs font-medium text-[#F4F0E8] hover:border-[#FF762E]/60 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download TXT</span>
          </button>

          <button
            type="button"
            onClick={() => onAskAssistant(scan)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#A78BFA]/45 bg-[#A78BFA]/10 px-3.5 py-2 text-xs font-semibold text-[#F4F0E8] hover:bg-[#A78BFA]/20 transition-colors cursor-pointer"
          >
            <Bot className="h-3.5 w-3.5 text-[#A78BFA]" />
            <span>Ask AI Assistant</span>
          </button>

          <button
            type="button"
            onClick={onScanAgain}
            className="neon-gradient-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Scan Again</span>
          </button>
        </div>
      </div>

      {/* Hero Risk Gauge + Summary */}
      <div className={`rounded-2xl border ${risk.borderClass} bg-[#202020] p-6 sm:p-8`}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-4 flex flex-col items-center justify-center text-center">
            <div className="relative h-36 w-36 flex items-center justify-center">
              <svg className="h-36 w-36 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  stroke="#2E2E2E"
                  strokeWidth="10"
                  fill="none"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  stroke={risk.colorHex}
                  strokeWidth="10"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <RiskIcon className={`h-6 w-6 ${risk.textClass} mb-1`} />
                <span className="font-mono-tabular text-lg font-bold text-[#F4F0E8]">
                  {scan.riskScore !== null ? `${scan.riskScore}/100` : 'N/A'}
                </span>
              </div>
            </div>
            <p className={`font-display text-xl font-bold mt-3 ${risk.textClass}`}>
              {scan.riskLevel}
            </p>
            <p className="text-xs text-[#AAA9A6] mt-1">
              Confidence: <span className="text-[#F4F0E8] font-medium">{scan.confidence}</span>
            </p>
          </div>

          <div className="md:col-span-8 space-y-4">
            <div>
              <p className="text-xs font-medium text-[#AAA9A6] mb-1">Assessment Summary</p>
              <p className="text-base sm:text-lg leading-relaxed text-[#F4F0E8]">{scan.summary}</p>
            </div>

            <div className="rounded-xl border border-[#383838] bg-[#161616] p-4">
              <p className="text-xs font-medium text-[#AAA9A6] mb-1">Submitted Target Preview</p>
              <p className="font-mono-tabular text-xs text-[#F4F0E8] break-all">
                {scan.inputPreview}
              </p>
              {scan.qrPayload && (
                <p className="font-mono-tabular text-xs text-[#FFD447] mt-2 break-all">
                  Decoded QR Payload: {scan.qrPayload}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Payment Screenshot Details (if applicable) */}
      {scan.paymentDetails && (
        <div className="rounded-2xl border border-[#FFD447]/40 bg-[#202020] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-semibold text-[#F4F0E8]">
              Extracted Payment Details
            </h2>
            <span className="text-xs font-medium text-[#FFD447]">
              Visual extraction only — verify settlement in your official bank/UPI app
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              { label: 'Amount', value: scan.paymentDetails.amount },
              { label: 'Recipient', value: scan.paymentDetails.recipient },
              { label: 'Transaction / UTR ID', value: scan.paymentDetails.transactionId },
              { label: 'Date & Time', value: scan.paymentDetails.dateTime },
              { label: 'Payment App', value: scan.paymentDetails.paymentApp },
              { label: 'Status Text', value: scan.paymentDetails.statusText },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-[#383838] bg-[#181818] p-3.5">
                <p className="text-[11px] text-[#AAA9A6]">{item.label}</p>
                <p className="font-mono-tabular text-sm font-medium text-[#F4F0E8] mt-1 break-words">
                  {item.value || 'Not clearly visible'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* URL Inspection Breakdown (if applicable) */}
      {scan.urlInspection && (
        <div className="rounded-2xl border border-[#383838] bg-[#202020] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[#F4F0E8]">
              Link & Domain Structure Inspection
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#AAA9A6]">
              <Lock className="h-3.5 w-3.5 text-[#FFD447]" />
              <span>
                {scan.urlInspection.isHttps
                  ? 'HTTPS present (encryption ≠ safety)'
                  : 'Unencrypted HTTP'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#383838] bg-[#181818] p-3.5">
              <p className="text-[11px] text-[#AAA9A6]">Target Hostname</p>
              <p className="font-mono-tabular text-sm text-[#F4F0E8] mt-1 break-all">
                {scan.urlInspection.hostname}
              </p>
            </div>
            <div className="rounded-xl border border-[#383838] bg-[#181818] p-3.5">
              <p className="text-[11px] text-[#AAA9A6]">Redirect Hops Checked</p>
              <p className="font-mono-tabular text-sm text-[#F4F0E8] mt-1">
                {scan.urlInspection.redirectsChecked
                  ? `${scan.urlInspection.redirectChain.length} hop(s)`
                  : 'Not reachable / skipped'}
              </p>
            </div>
            <div className="rounded-xl border border-[#383838] bg-[#181818] p-3.5">
              <p className="text-[11px] text-[#AAA9A6]">Lookalike Target</p>
              <p className="text-sm font-medium text-[#FF9A4D] mt-1">
                {scan.urlInspection.lookalikeTarget || 'None flagged'}
              </p>
            </div>
          </div>

          {scan.urlInspection.redirectChain.length > 1 && (
            <div className="rounded-xl border border-[#383838] bg-[#161616] p-3.5">
              <p className="text-xs text-[#AAA9A6] mb-1.5 flex items-center gap-1.5">
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Observed Redirect Path (never opened in browser)</span>
              </p>
              <p className="font-mono-tabular text-xs text-[#F4F0E8] break-all">
                {scan.urlInspection.redirectChain.join('  →  ')}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Detected Signals & Evidence */}
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#F4F0E8]">
            Observed Signals & Evidence
          </h2>
          <p className="text-xs text-[#AAA9A6] mt-0.5">
            Concrete technical and linguistic findings identified in the submitted material
          </p>
        </div>

        {scan.signals.length === 0 ? (
          <div className="rounded-2xl border border-[#383838] bg-[#202020] p-6 text-sm text-[#AAA9A6]">
            No strong suspicious indicators were detected in the submitted sample. Still verify
            unfamiliar senders independently.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scan.signals.map((sig) => {
              const Icon =
                sig.severity === 'danger'
                  ? AlertTriangle
                  : sig.severity === 'warning'
                    ? AlertCircle
                    : Info;
              const sevColor =
                sig.severity === 'danger'
                  ? 'text-[#FF525C]'
                  : sig.severity === 'warning'
                    ? 'text-[#FFD447]'
                    : 'text-[#63DDA0]';
              const sevLabel =
                sig.severity === 'danger'
                  ? 'High Risk Signal'
                  : sig.severity === 'warning'
                    ? 'Caution Signal'
                    : 'Informational';

              return (
                <div
                  key={sig.id}
                  className="rounded-2xl border border-[#383838] bg-[#202020] p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${sevColor}`}>
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{sevLabel}</span>
                    </span>
                    <span className="text-[#AAA9A6]">
                      {formatSignalSourceLabel(sig.source)}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#F4F0E8]">
                    {sig.title}
                  </h3>
                  <p className="text-sm text-[#AAA9A6] leading-relaxed">{sig.detail}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SIGNATURE FEATURE: Why It's a Trap */}
      <div className="rounded-2xl border border-[#A78BFA]/35 bg-[#1B1926]/65 p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <BrainCircuit className="h-6 w-6 text-[#A78BFA] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F4F0E8]">
              Why It’s a Trap — Psychological Tactics
            </h2>
            <p className="text-sm text-[#AAA9A6] mt-1">
              Scammers exploit predictable mental triggers. Each card clarifies whether a cue was
              directly observed or inferred from framing.
            </p>
          </div>
        </div>

        {scan.psychologicalTactics.length === 0 ? (
          <p className="text-sm text-[#AAA9A6]">
            No prominent psychological manipulation tactics were identified in this submission.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scan.psychologicalTactics.map((tac, idx) => (
              <div
                key={`${tac.tactic}-${idx}`}
                className="rounded-xl border border-[#383838] bg-[#161616] p-5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#FFD447]">{tac.tactic}</h3>
                  <span className="text-xs text-[#A78BFA] font-medium">
                    {tac.basis === 'observed' ? 'Observed Cue' : 'Inferred Tactic'}
                  </span>
                </div>
                <p className="text-sm text-[#F4F0E8]/90 leading-relaxed">{tac.explanation}</p>
                {tac.quoteOrTrigger && (
                  <p className="font-mono-tabular text-xs text-[#AAA9A6] pt-1 border-t border-[#383838]/70">
                    Trigger: “{tac.quoteOrTrigger}”
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Safe Next Steps & Safe Reply Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className={`${
            scan.safeReplySuggestions.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
          } rounded-2xl border border-[#383838] bg-[#202020] p-6 space-y-4`}
        >
          <div className="flex items-center gap-2 text-[#63DDA0]">
            <CheckCircle2 className="h-5 w-5" />
            <h2 className="font-display text-xl font-bold text-[#F4F0E8]">Safe Next Steps</h2>
          </div>

          <div className="divide-y divide-[#383838]">
            {scan.safeNextSteps.map((step, idx) => (
              <div key={`${step.title}-${idx}`} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2 text-xs font-semibold mb-1">
                  <span className="font-mono-tabular text-[#FF9A4D]">0{idx + 1}.</span>
                  <span className="text-[#F4F0E8] text-sm">{step.title}</span>
                </div>
                <p className="text-sm text-[#AAA9A6] leading-relaxed pl-6">{step.description}</p>
              </div>
            ))}
          </div>
        </div>

        {scan.safeReplySuggestions.length > 0 && (
          <div className="lg:col-span-5 rounded-2xl border border-[#383838] bg-[#202020] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#FFD447]">
              <MessageSquareQuote className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold text-[#F4F0E8]">
                Safe Reply Generator
              </h2>
            </div>
            <p className="text-xs text-[#AAA9A6]">
              If you choose to respond or decline politely without sharing data, copy a verified
              safe reply below:
            </p>
            <div className="space-y-3">
              {scan.safeReplySuggestions.map((reply, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#383838] bg-[#161616] p-3.5 space-y-2.5"
                >
                  <p className="text-sm text-[#F4F0E8] leading-relaxed">“{reply}”</p>
                  <button
                    type="button"
                    onClick={() => handleCopyReply(reply, idx)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF9A4D] hover:text-[#FFD447] cursor-pointer"
                  >
                    {copiedReplyIndex === idx ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#63DDA0]" />
                        <span className="text-[#63DDA0]">Copied to clipboard</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Safe Reply</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Important Limitations */}
      <div className="rounded-2xl border border-[#383838] bg-[#181818] p-6">
        <h3 className="font-display text-base font-semibold text-[#F4F0E8] mb-3">
          Confidence & Important Limitations
        </h3>
        <ul className="space-y-2 text-xs sm:text-sm text-[#AAA9A6] list-disc pl-5">
          {scan.limitations.map((lim, i) => (
            <li key={i}>{lim}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
