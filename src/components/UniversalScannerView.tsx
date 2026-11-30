import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  Briefcase,
  FileText,
  Globe,
  Loader2,
  Mail,
  MessageSquareWarning,
  QrCode,
  ReceiptIndianRupee,
  ScanSearch,
  Upload,
  X,
} from 'lucide-react';
import { submitScan } from '../lib/api';
import { decodeQrFromFile } from '../lib/qrDecoder';
import { CONTENT_TYPE_META } from '../lib/riskHelpers';
import type { ConfigStatus, ScanContentType, ScanRecord } from '../types/scan';

interface UniversalScannerViewProps {
  initialMode: ScanContentType;
  configStatus: ConfigStatus | null;
  onScanComplete: (record: ScanRecord) => void;
}

const MODES: Array<{
  id: ScanContentType;
  label: string;
  icon: typeof MessageSquareWarning;
}> = [
  { id: 'message', label: 'Message / SMS', icon: MessageSquareWarning },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'url', label: 'Website / URL', icon: Globe },
  { id: 'qr', label: 'QR Code', icon: QrCode },
  { id: 'payment_image', label: 'Payment Proof', icon: ReceiptIndianRupee },
  { id: 'document', label: 'PDF / Job Offer', icon: Briefcase },
];

const SAMPLES: Partial<Record<ScanContentType, { label: string; value: string }>> = {
  message: {
    label: 'Load Sample KYC SMS',
    value:
      'URGENT: Dear SBI customer, your YONO KYC has expired today. Your bank account will be blocked within 30 minutes. Update PAN immediately at http://sbi-kyc-verify-now.xyz/login and confirm OTP sent to your number.',
  },
  email: {
    label: 'Load Sample Phishing Email',
    value:
      'From: Payroll Support <hr-benefits-update@gmail.com>\nSubject: Final Notice: Confirm Salary Account Within 2 Hours\n\nAll employees must verify their bank credentials and Aadhaar copy on the portal below before 5 PM today or salary disbursement will be frozen: https://amaz0n-payroll-verify.top/auth',
  },
  url: {
    label: 'Load Sample Lookalike URL',
    value: 'http://hdfc-kyc-reward-claim.xyz/verify-otp',
  },
  document: {
    label: 'Load Sample Job Offer Text',
    value:
      'OFFER OF APPOINTMENT — Work From Home Data Analyst\nSalary: Rs. 85,000/month for 2 hours daily.\nContact HR Manager via WhatsApp or hr.globalrecruit99@gmail.com.\nNote: To dispatch your company MacBook and ID card, pay a refundable registration and security deposit of Rs. 2,499 within 4 hours via UPI.',
  },
};

const MAX_FILE_BYTES = 8 * 1024 * 1024;

export function UniversalScannerView({
  initialMode,
  configStatus,
  onScanComplete,
}: UniversalScannerViewProps) {
  const [mode, setMode] = useState<ScanContentType>(initialMode);
  const [textInput, setTextInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [qrPayload, setQrPayload] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStageText, setScanStageText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
    };
  }, []);

  const handleModeChange = (next: ScanContentType) => {
    scanAbortRef.current?.abort();
    setMode(next);
    setErrorMsg(null);
    setSelectedFile(null);
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setFilePreviewUrl(null);
    setQrPayload('');
  };

  const validateAndAttachFile = async (file: File) => {
    setErrorMsg(null);
    if (file.size === 0) {
      setErrorMsg('Uploaded file appears empty. Please choose a valid file.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg('File exceeds the 8 MB limit. Please choose a smaller file.');
      return;
    }

    const mime = file.type.toLowerCase();
    const isImage = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(mime);
    const isPdf = mime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if ((mode === 'qr' || mode === 'payment_image') && !isImage) {
      setErrorMsg('Please upload a PNG, JPG, JPEG, or WEBP image file.');
      return;
    }
    if (mode === 'document' && !isImage && !isPdf) {
      setErrorMsg('Please upload a PDF document or PNG/JPG/WEBP image.');
      return;
    }

    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setSelectedFile(file);
    setFilePreviewUrl(isImage ? URL.createObjectURL(file) : null);

    if (mode === 'qr' && isImage) {
      const decoded = await decodeQrFromFile(file);
      if (decoded) {
        setQrPayload(decoded);
      } else {
        setQrPayload('');
      }
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      await validateAndAttachFile(dropped);
    }
  };

  const clearAttachment = () => {
    setSelectedFile(null);
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setFilePreviewUrl(null);
    setQrPayload('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRunScan = async () => {
    if (isScanning) return;
    setErrorMsg(null);

    if ((mode === 'message' || mode === 'email') && textInput.trim().length < 6) {
      setErrorMsg('Please paste at least a short message or email snippet to inspect.');
      return;
    }
    if (mode === 'url' && !urlInput.trim()) {
      setErrorMsg('Please enter a website URL or domain to inspect.');
      return;
    }
    if (mode === 'qr' && !selectedFile && !qrPayload.trim()) {
      setErrorMsg('Please upload a QR code image or paste a decoded QR payload.');
      return;
    }
    if (mode === 'payment_image' && !selectedFile) {
      setErrorMsg('Please upload a payment screenshot image to analyze.');
      return;
    }
    if (mode === 'document' && !selectedFile && !textInput.trim()) {
      setErrorMsg('Please upload a PDF/image offer document or paste its text.');
      return;
    }

    setIsScanning(true);
    setScanStageText('Starting real-time safety analysis...');
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    try {
      const result = await submitScan({
        contentType: mode,
        textInput: textInput.trim() || undefined,
        urlInput: urlInput.trim() || undefined,
        qrPayload: qrPayload.trim() || undefined,
        file: selectedFile,
        signal: controller.signal,
        onProgress: (message) => setScanStageText(message),
      });
      onScanComplete(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'Request cancelled.') return;
      setErrorMsg(err instanceof Error ? err.message : 'Scan failed. Please try again.');
    } finally {
      setIsScanning(false);
    }
  };

  const meta = CONTENT_TYPE_META[mode];
  const sample = SAMPLES[mode];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#383838] pb-5">
        <p className="text-sm font-medium text-[#FF9A4D] mb-1">Universal Scanner</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F0E8]">
          Inspect Any Suspicious Content
        </h1>
        <p className="text-sm text-[#AAA9A6] mt-1">
          Choose the content format below to run deterministic extraction plus AI evidence analysis.
        </p>
      </div>

      {configStatus && !configStatus.anyAiConfigured && (
        <div className="rounded-xl border border-[#FF525C]/50 bg-[#FF525C]/10 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-[#FF525C] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-[#F4F0E8]">AI API Key Not Configured</p>
            <p className="text-[#AAA9A6] mt-0.5">
              Set <span className="font-mono-tabular text-[#F4F0E8]">GEMINI_API_KEY</span> or{' '}
              <span className="font-mono-tabular text-[#F4F0E8]">ADAPTION_API_KEY</span> in
              Settings &gt; Secrets before running live scans.
            </p>
          </div>
        </div>
      )}

      {/* Content Type Segmented Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeChange(m.id)}
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'border-[#FF762E] bg-[#FF762E]/15 text-[#FFD447]'
                  : 'border-[#383838] bg-[#181818] text-[#AAA9A6] hover:bg-[#202020] hover:text-[#F4F0E8]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Scanner Card */}
      <div className="relative rounded-2xl border border-[#383838] bg-[#202020] p-6 sm:p-8 overflow-hidden">
        {/* Animated Scanning Overlay */}
        {isScanning && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#101010]/92 backdrop-blur-md p-6 text-center">
            <div className="relative flex h-24 w-24 items-center justify-center mb-5">
              <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#FF762E] animate-ring-slow" />
              <div className="absolute inset-2.5 rounded-full border border-[#FFD447]/70 animate-ring-reverse" />
              <Loader2 className="h-8 w-8 text-[#FFD447] animate-spin" />
            </div>
            <p className="font-display text-xl font-bold text-[#F4F0E8]">Analyzing Evidence...</p>
            <p className="text-sm text-[#FF9A4D] mt-2">{scanStageText}</p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F4F0E8]">{meta.label}</h2>
            <p className="text-xs text-[#AAA9A6] mt-0.5">{meta.description}</p>
          </div>

          {sample && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                if (mode === 'url') {
                  setUrlInput(sample.value);
                } else {
                  setTextInput(sample.value);
                }
              }}
              className="self-start sm:self-auto rounded-lg border border-[#383838] bg-[#181818] px-3.5 py-2 text-xs font-medium text-[#FFD447] hover:border-[#FF762E]/60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {sample.label}
            </button>
          )}
        </div>

        {/* Mode-Specific Inputs */}
        {(mode === 'message' || mode === 'email') && (
          <div className="space-y-3">
            <label htmlFor="scanner-text" className="block text-xs font-medium text-[#AAA9A6]">
              {mode === 'message'
                ? 'Paste suspicious WhatsApp, Telegram, or SMS message'
                : 'Paste full email headers, subject, and body'}
            </label>
            <textarea
              id="scanner-text"
              rows={7}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                mode === 'message'
                  ? 'Example: Your bank KYC is suspended. Click here to update within 15 minutes...'
                  : 'Example: From: support@verify-account.xyz — Subject: Immediate action required...'
              }
              className="w-full rounded-xl border border-[#383838] bg-[#141414] p-4 text-sm text-[#F4F0E8] placeholder:text-[#AAA9A6]/50 focus:border-[#FF762E] focus:outline-none"
            />
            <div className="flex items-center justify-between text-xs text-[#AAA9A6]">
              <span>All pasted text is analyzed without opening embedded links.</span>
              <span className="font-mono-tabular">{textInput.length} / 25,000 chars</span>
            </div>
          </div>
        )}

        {mode === 'url' && (
          <div className="space-y-4">
            <label htmlFor="scanner-url" className="block text-xs font-medium text-[#AAA9A6]">
              Enter suspicious website URL or shortened link
            </label>
            <input
              id="scanner-url"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example-login-verify.xyz/auth"
              className="w-full rounded-xl border border-[#383838] bg-[#141414] px-4 py-3.5 font-mono-tabular text-sm text-[#F4F0E8] placeholder:text-[#AAA9A6]/50 focus:border-[#FF762E] focus:outline-none"
            />
            <p className="text-xs text-[#AAA9A6]">
              TruthLens inspects domain patterns, lookalikes, and redirects safely on the server—it
              never opens the link in your browser.
            </p>
          </div>
        )}

        {(mode === 'qr' || mode === 'payment_image' || mode === 'document') && (
          <div className="space-y-5">
            {/* Drag & Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
                isDragging
                  ? 'border-[#FFD447] bg-[#FF762E]/10'
                  : 'border-[#383838] bg-[#161616] hover:border-[#FF762E]/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={
                  mode === 'document'
                    ? '.pdf,image/png,image/jpeg,image/webp'
                    : 'image/png,image/jpeg,image/webp'
                }
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) validateAndAttachFile(file);
                }}
                className="sr-only"
                id="scanner-file-input"
              />

              {!selectedFile ? (
                <div className="space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#383838] bg-[#202020]">
                    <Upload className="h-5 w-5 text-[#FF9A4D]" />
                  </div>
                  <div>
                    <label
                      htmlFor="scanner-file-input"
                      className="inline-block rounded-lg border border-[#FF762E]/50 bg-[#FF762E]/15 px-4 py-2 text-xs font-semibold text-[#FFD447] hover:bg-[#FF762E]/25 cursor-pointer transition-colors"
                    >
                      Choose File
                    </label>
                    <span className="block text-xs text-[#AAA9A6] mt-2">
                      or drag and drop directly here
                    </span>
                  </div>
                  <p className="text-[11px] text-[#AAA9A6]">
                    Accepted:{' '}
                    <span className="text-[#F4F0E8]">
                      {mode === 'document' ? 'PDF, PNG, JPG, WEBP' : 'PNG, JPG, WEBP'}
                    </span>{' '}
                    · Max size <span className="font-mono-tabular text-[#F4F0E8]">8 MB</span>
                  </p>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-left bg-[#202020] rounded-xl p-4 border border-[#383838]">
                  <div className="flex items-center gap-4 min-w-0">
                    {filePreviewUrl ? (
                      <img
                        src={filePreviewUrl}
                        alt="Uploaded scan preview"
                        className="h-16 w-16 rounded-lg object-cover border border-[#383838] shrink-0"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-[#383838] bg-[#181818] shrink-0">
                        <FileText className="h-7 w-7 text-[#FFD447]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4F0E8] truncate">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono-tabular text-xs text-[#AAA9A6] mt-0.5">
                        {(selectedFile.size / 1024).toFixed(1)} KB · {selectedFile.type || 'file'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearAttachment}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#383838] bg-[#181818] px-3 py-1.5 text-xs text-[#AAA9A6] hover:text-[#FF525C] cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              )}
            </div>

            {mode === 'qr' && (
              <div className="space-y-2">
                <label htmlFor="qr-payload-input" className="block text-xs font-medium text-[#AAA9A6]">
                  Decoded QR Payload (auto-filled when readable, or paste manually)
                </label>
                <input
                  id="qr-payload-input"
                  type="text"
                  value={qrPayload}
                  onChange={(e) => setQrPayload(e.target.value)}
                  placeholder="https://... or upi://pay?pa=..."
                  className="w-full rounded-xl border border-[#383838] bg-[#141414] px-4 py-3 font-mono-tabular text-xs text-[#F4F0E8] placeholder:text-[#AAA9A6]/50 focus:border-[#FF762E] focus:outline-none"
                />
              </div>
            )}

            {mode === 'payment_image' && (
              <div className="space-y-2">
                <label htmlFor="payment-context" className="block text-xs font-medium text-[#AAA9A6]">
                  Optional context (e.g. buyer claimed they sent ₹4,500 via UPI)
                </label>
                <input
                  id="payment-context"
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Optional: describe who sent this screenshot and what they asked for"
                  className="w-full rounded-xl border border-[#383838] bg-[#141414] px-4 py-3 text-sm text-[#F4F0E8] placeholder:text-[#AAA9A6]/50 focus:border-[#FF762E] focus:outline-none"
                />
              </div>
            )}

            {mode === 'document' && (
              <div className="space-y-2">
                <label htmlFor="doc-text-extra" className="block text-xs font-medium text-[#AAA9A6]">
                  Or paste offer letter / document text directly
                </label>
                <textarea
                  id="doc-text-extra"
                  rows={4}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Paste job offer text, recruiter terms, or fee requests if you don't have a PDF..."
                  className="w-full rounded-xl border border-[#383838] bg-[#141414] p-3.5 text-sm text-[#F4F0E8] placeholder:text-[#AAA9A6]/50 focus:border-[#FF762E] focus:outline-none"
                />
              </div>
            )}
          </div>
        )}

        {/* Error feedback */}
        {errorMsg && (
          <div className="mt-5 rounded-xl border border-[#FF525C]/50 bg-[#FF525C]/10 p-4 text-sm text-[#FF525C] flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Submit Action */}
        <div className="mt-6 pt-5 border-t border-[#383838] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-[#AAA9A6]">
            Analysis uses deterministic extraction + server-side AI reasoning. No uploaded files are
            shared publicly.
          </p>
          <button
            type="button"
            disabled={isScanning}
            onClick={handleRunScan}
            className="neon-gradient-btn inline-flex items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <ScanSearch className="h-4 w-4" />
            <span>Analyze Content</span>
          </button>
        </div>
      </div>
    </div>
  );
}
