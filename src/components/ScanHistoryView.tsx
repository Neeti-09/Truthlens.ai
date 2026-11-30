import { useMemo, useState } from 'react';
import { ArrowRight, History, Search, Trash2 } from 'lucide-react';
import type { RiskLevel, ScanContentType, ScanRecord } from '../types/scan';
import { CONTENT_TYPE_META, formatScanDate, getRiskAppearance } from '../lib/riskHelpers';

interface ScanHistoryViewProps {
  scans: ScanRecord[];
  onOpenReport: (scan: ScanRecord) => void;
  onDeleteScan: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onStartNewScan: () => void;
}

export function ScanHistoryView({
  scans,
  onOpenReport,
  onDeleteScan,
  onClearAll,
  onStartNewScan,
}: ScanHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ScanContentType>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | RiskLevel>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredScans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scans.filter((scan) => {
      if (typeFilter !== 'all' && scan.contentType !== typeFilter) return false;
      if (riskFilter !== 'all' && scan.riskLevel !== riskFilter) return false;
      if (!q) return true;
      return (
        scan.inputPreview.toLowerCase().includes(q) ||
        scan.summary.toLowerCase().includes(q) ||
        scan.riskLevel.toLowerCase().includes(q)
      );
    });
  }, [scans, searchQuery, typeFilter, riskFilter]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteScan(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#383838] pb-5">
        <div>
          <p className="text-sm font-medium text-[#FF9A4D] mb-1">Saved Evidence Archive</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F0E8]">
            Scan History
          </h1>
          <p className="text-sm text-[#AAA9A6] mt-1">
            Review past threat assessments, reopen evidence reports, or delete records anytime.
          </p>
        </div>

        {scans.length > 0 && (
          <div className="flex items-center gap-2">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#383838] bg-[#202020] px-4 py-2 text-xs font-medium text-[#AAA9A6] hover:border-[#FF525C]/60 hover:text-[#FF525C] transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-[#FF525C]/50 bg-[#FF525C]/10 px-3 py-1.5">
                <span className="text-xs text-[#F4F0E8]">Delete all records?</span>
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAll();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-[#FF525C] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-xs text-[#AAA9A6] hover:text-[#F4F0E8] px-1.5 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="h-4 w-4 text-[#AAA9A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search summaries, URLs, or message snippets..."
            className="w-full rounded-xl border border-[#383838] bg-[#181818] pl-10 pr-4 py-2.5 text-sm text-[#F4F0E8] placeholder:text-[#AAA9A6]/50 focus:border-[#FF762E] focus:outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by content type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | ScanContentType)}
            className="w-full rounded-xl border border-[#383838] bg-[#181818] px-3.5 py-2.5 text-sm text-[#F4F0E8] focus:border-[#FF762E] focus:outline-none"
          >
            <option value="all">All Content Types</option>
            <option value="message">Message / SMS</option>
            <option value="email">Email</option>
            <option value="url">Website / URL</option>
            <option value="qr">QR Code</option>
            <option value="payment_image">Payment Proof</option>
            <option value="document">PDF / Job Offer</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by risk level"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'all' | RiskLevel)}
            className="w-full rounded-xl border border-[#383838] bg-[#181818] px-3.5 py-2.5 text-sm text-[#F4F0E8] focus:border-[#FF762E] focus:outline-none"
          >
            <option value="all">All Risk Levels</option>
            <option value="Critical Risk">Critical Risk</option>
            <option value="High Risk">High Risk</option>
            <option value="Medium Risk">Medium Risk</option>
            <option value="Low Risk">Low Risk</option>
            <option value="Unable to Determine">Unable to Determine</option>
          </select>
        </div>
      </div>

      {/* Results List */}
      {scans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#383838] bg-[#181818] p-12 text-center">
          <History className="h-10 w-10 text-[#FF9A4D] mx-auto mb-3" />
          <h2 className="font-display text-xl font-semibold text-[#F4F0E8]">
            No scan history yet
          </h2>
          <p className="text-sm text-[#AAA9A6] mt-1 max-w-md mx-auto mb-5">
            Run a scan on a suspicious text, website link, QR code, payment screenshot, or job
            offer PDF to save your first report here.
          </p>
          <button
            type="button"
            onClick={onStartNewScan}
            className="neon-gradient-btn rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer"
          >
            Start Your First Scan
          </button>
        </div>
      ) : filteredScans.length === 0 ? (
        <div className="rounded-2xl border border-[#383838] bg-[#202020] p-8 text-center">
          <p className="text-sm text-[#AAA9A6]">No scan records match your current filters.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#383838] bg-[#202020] divide-y divide-[#383838]">
          {filteredScans.map((scan) => {
            const risk = getRiskAppearance(scan.riskLevel);
            return (
              <div
                key={scan.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#252525] transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#AAA9A6]">
                    <span className="font-semibold text-[#F4F0E8]">
                      {CONTENT_TYPE_META[scan.contentType]?.label || scan.contentType}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{formatScanDate(scan.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${risk.textClass}`}>{scan.riskLevel}</span>
                  </div>
                  <p className="text-sm font-medium text-[#F4F0E8] truncate">
                    {scan.inputPreview}
                  </p>
                  <p className="text-xs text-[#AAA9A6] line-clamp-2">{scan.summary}</p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenReport(scan)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#383838] bg-[#181818] px-3.5 py-2 text-xs font-semibold text-[#FFD447] hover:border-[#FF762E]/60 transition-colors cursor-pointer"
                  >
                    <span>View Report</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === scan.id}
                    onClick={() => handleDelete(scan.id)}
                    aria-label={`Delete scan ${scan.inputPreview}`}
                    className="inline-flex items-center justify-center rounded-xl border border-[#383838] bg-[#181818] p-2 text-[#AAA9A6] hover:border-[#FF525C]/60 hover:text-[#FF525C] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
