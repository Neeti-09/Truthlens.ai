import {
  ArrowRight,
  Bot,
  Briefcase,
  Globe,
  Lightbulb,
  Mail,
  MessageSquareWarning,
  QrCode,
  ReceiptIndianRupee,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  ConfigStatus,
  ScanContentType,
  ScanRecord,
  ScanStats,
  UserSettings,
} from '../types/scan';
import { CONTENT_TYPE_META, formatScanDate, getRiskAppearance } from '../lib/riskHelpers';
import type { AppPage } from './LandingPage';

interface DashboardViewProps {
  settings: UserSettings;
  stats: ScanStats;
  scans: ScanRecord[];
  configStatus: ConfigStatus | null;
  onNavigate: (page: AppPage, presetMode?: ScanContentType) => void;
  onOpenReport: (scan: ScanRecord) => void;
}

const QUICK_SHORTCUTS: Array<{
  mode: ScanContentType;
  label: string;
  sub: string;
  icon: typeof MessageSquareWarning;
  color: string;
}> = [
  {
    mode: 'message',
    label: 'WhatsApp / SMS',
    sub: 'OTP & KYC lures',
    icon: MessageSquareWarning,
    color: 'text-[#FF762E]',
  },
  {
    mode: 'email',
    label: 'Email Check',
    sub: 'Phishing & spoofing',
    icon: Mail,
    color: 'text-[#FFD447]',
  },
  {
    mode: 'url',
    label: 'Website URL',
    sub: 'Lookalike domains',
    icon: Globe,
    color: 'text-[#FF9A4D]',
  },
  {
    mode: 'qr',
    label: 'QR Code',
    sub: 'Decode before scan',
    icon: QrCode,
    color: 'text-[#63DDA0]',
  },
  {
    mode: 'payment_image',
    label: 'Payment Proof',
    sub: 'Screenshot checks',
    icon: ReceiptIndianRupee,
    color: 'text-[#FFD447]',
  },
  {
    mode: 'document',
    label: 'Job Offer / PDF',
    sub: 'Advance-fee traps',
    icon: Briefcase,
    color: 'text-[#A78BFA]',
  },
];

const SAFETY_TIPS = [
  {
    title: 'Never scan a QR code to receive money',
    detail: 'QR codes and UPI PINs authorize outgoing payments only. Receiving funds never requires entering a PIN.',
  },
  {
    title: 'Verify payment screenshots inside your bank app',
    detail: 'Visual screenshots can be edited cleanly. Wait for actual settled balance inside your official banking or UPI app.',
  },
  {
    title: 'HTTPS lock icons do not mean a site is legitimate',
    detail: 'Phishing domains routinely obtain valid TLS certificates. Inspect the exact root domain before logging in.',
  },
];

export function DashboardView({
  settings,
  stats,
  scans,
  configStatus,
  onNavigate,
  onOpenReport,
}: DashboardViewProps) {
  const recentScans = scans.slice(0, 5);
  const total = stats.totalScans;

  const distributionRows = [
    { label: 'Critical / High Risk', count: stats.highOrCriticalCount, color: '#FF525C' },
    { label: 'Medium Risk', count: stats.mediumCount, color: '#FFD447' },
    { label: 'Low Risk', count: stats.lowCount, color: '#63DDA0' },
    { label: 'Unable to Determine', count: stats.unableCount, color: '#A78BFA' },
  ];

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#383838] pb-6">
        <div>
          <p className="text-sm text-[#FF9A4D] font-medium mb-1">Digital Safety Command</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F0E8]">
            Welcome back, {settings.displayName}
          </h1>
          <p className="text-sm text-[#AAA9A6] mt-1">
            Inspect suspicious messages, payment proofs, links, and documents in seconds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="inline-flex items-center gap-2.5 rounded-xl border border-[#383838] bg-[#202020] px-4 py-2.5 text-sm font-medium text-[#F4F0E8] hover:border-[#FF762E]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Bot className="h-4 w-4 text-[#FFD447]" />
          <span>Ask TruthLens Assistant</span>
        </button>
      </div>

      {/* AI Configuration Alert if needed */}
      {configStatus && !configStatus.anyAiConfigured && (
        <div className="rounded-2xl border border-[#FF525C]/50 bg-[#FF525C]/10 p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-[#FF525C] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#F4F0E8]">
                AI Engine Configuration Required
              </h2>
              <p className="text-sm text-[#AAA9A6] mt-1">
                No server-side AI API key (`GEMINI_API_KEY` or `ADAPTION_API_KEY`) is currently
                configured. Add a key in Settings &gt; Secrets to enable live scam analysis.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Universal Scanner Hero Card */}
      <div className="rounded-2xl border border-[#383838] bg-gradient-to-br from-[#222222] via-[#1B1B1B] to-[#151515] p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-[#FFD447] mb-2">
              <ScanSearch className="h-4 w-4" />
              <span>Universal Multi-Modal Threat Scanner</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F4F0E8]">
              Something look urgent, too good to be true, or slightly off?
            </h2>
            <p className="text-sm text-[#AAA9A6] mt-2 leading-relaxed">
              Paste any text or URL, or upload a QR code, payment screenshot, or PDF job offer.
              TruthLens surfaces concrete signals, explains the psychological trap, and gives you
              safe next steps.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('scanner', 'message')}
            className="neon-gradient-btn inline-flex items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open Universal Scanner</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* 6 Quick Scan Shortcuts */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-7 pt-6 border-t border-[#383838]/80">
          {QUICK_SHORTCUTS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.mode}
                type="button"
                onClick={() => onNavigate('scanner', item.mode)}
                className="group rounded-xl border border-[#383838] bg-[#181818] p-3.5 text-left hover:border-[#FF762E]/70 hover:bg-[#242424] transition-all cursor-pointer"
              >
                <Icon className={`h-5 w-5 ${item.color} mb-2.5`} />
                <p className="text-xs font-semibold text-[#F4F0E8] truncate">{item.label}</p>
                <p className="text-[11px] text-[#AAA9A6] truncate mt-0.5">{item.sub}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Real Scan Statistics + Risk Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-[#383838] bg-[#202020] p-6">
          <h3 className="font-display text-lg font-semibold text-[#F4F0E8] mb-1">
            Stored Scan Summary
          </h3>
          <p className="text-xs text-[#AAA9A6] mb-5">
            Calculated directly from your saved analysis reports
          </p>

          {total === 0 ? (
            <div className="rounded-xl border border-dashed border-[#383838] bg-[#181818] p-6 text-center">
              <ShieldCheck className="h-8 w-8 text-[#FF9A4D] mx-auto mb-3" />
              <p className="text-sm font-medium text-[#F4F0E8]">No scans recorded yet</p>
              <p className="text-xs text-[#AAA9A6] mt-1 mb-4">
                Run your first scan to see real risk distributions and saved evidence metrics here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="rounded-lg border border-[#FF762E]/50 bg-[#FF762E]/10 px-4 py-2 text-xs font-semibold text-[#FFD447] hover:bg-[#FF762E]/20 transition-colors cursor-pointer"
              >
                Run First Scan
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#181818] border border-[#383838] p-4">
                  <p className="text-xs text-[#AAA9A6]">Total Scans</p>
                  <p className="font-mono-tabular text-2xl font-bold text-[#F4F0E8] mt-1">
                    {stats.totalScans}
                  </p>
                </div>
                <div className="rounded-xl bg-[#181818] border border-[#383838] p-4">
                  <p className="text-xs text-[#AAA9A6]">High / Critical</p>
                  <p className="font-mono-tabular text-2xl font-bold text-[#FF525C] mt-1">
                    {stats.highOrCriticalCount}
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                {distributionRows.map((row) => {
                  const pct = total > 0 ? Math.round((row.count / total) * 100) : 0;
                  return (
                    <div key={row.label}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-[#F4F0E8]">{row.label}</span>
                        <span className="font-mono-tabular text-[#AAA9A6]">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#141414] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: row.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Recent Scan History */}
        <div className="lg:col-span-7 rounded-2xl border border-[#383838] bg-[#202020] p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#F4F0E8]">
                Recent Scan History
              </h3>
              <p className="text-xs text-[#AAA9A6]">
                Click any scan to reopen its full evidence report
              </p>
            </div>
            {scans.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium text-[#FF9A4D] hover:text-[#FFD447] transition-colors whitespace-nowrap cursor-pointer"
              >
                View All
              </button>
            )}
          </div>

          {recentScans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#383838] bg-[#181818] p-8 text-center">
              <p className="text-sm font-medium text-[#F4F0E8]">Your scan log is empty</p>
              <p className="text-xs text-[#AAA9A6] mt-1 max-w-sm mx-auto">
                Submitted messages, URLs, QR codes, payment proofs, and documents will appear here
                after analysis.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#383838]">
              {recentScans.map((scan) => {
                const risk = getRiskAppearance(scan.riskLevel);
                return (
                  <button
                    key={scan.id}
                    type="button"
                    onClick={() => onOpenReport(scan)}
                    className="w-full py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-left hover:bg-[#282828]/50 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-[#AAA9A6]">
                        <span className="font-medium text-[#F4F0E8]">
                          {CONTENT_TYPE_META[scan.contentType]?.shortLabel || scan.contentType}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{formatScanDate(scan.createdAt)}</span>
                      </div>
                      <p className="text-sm text-[#F4F0E8] truncate mt-1">{scan.inputPreview}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className={`text-xs font-semibold ${risk.textClass} whitespace-nowrap`}>
                        {scan.riskLevel}
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#AAA9A6]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Safety Tips + AI Assistant Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-[#383838] bg-[#202020] p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#FFD447] mb-4">
            <Lightbulb className="h-4 w-4" />
            <span>Core Scam Defense Habits</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {SAFETY_TIPS.map((tip) => (
              <div key={tip.title} className="space-y-1.5">
                <h4 className="text-sm font-semibold text-[#F4F0E8] leading-snug">{tip.title}</h4>
                <p className="text-xs text-[#AAA9A6] leading-relaxed">{tip.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#383838] bg-[#181818] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#A78BFA] mb-2">
              <Bot className="h-4 w-4" />
              <span>TruthLens AI Assistant</span>
            </div>
            <p className="text-sm text-[#AAA9A6] leading-relaxed">
              Need an explanation in simple English or Hindi, or unsure what to reply next? Ask
              our evidence-grounded assistant.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="mt-5 w-full rounded-xl border border-[#383838] bg-[#282828] px-4 py-2.5 text-sm font-semibold text-[#F4F0E8] hover:border-[#FF762E]/60 transition-colors cursor-pointer"
          >
            Open Safety Assistant
          </button>
        </div>
      </div>
    </div>
  );
}
