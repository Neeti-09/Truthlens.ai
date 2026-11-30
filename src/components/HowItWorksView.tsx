import { BrainCircuit, CheckCircle2, Layers, ShieldAlert, ShieldCheck } from 'lucide-react';

const STAGES = [
  {
    step: '01',
    title: 'Input Validation & Confinement',
    detail:
      'Validates text lengths, image MIME headers (PNG, JPG, WEBP), PDF structure, and an 8 MB ceiling before processing.',
  },
  {
    step: '02',
    title: 'Text, PDF & QR Extraction',
    detail:
      'Decodes QR matrices locally via jsQR, extracts selectable PDF text via pdfjs-dist, and prepares visual attachments cleanly.',
  },
  {
    step: '03',
    title: 'SSRF-Safe Link & Heuristic Inspection',
    detail:
      'Checks domain lookalikes, punycode, URL shorteners, HTTP vs HTTPS, safe server-side HEAD redirects (never opened in your browser), and deterministic scam keywords.',
  },
  {
    step: '04',
    title: 'AI Contextual & Psychological Analysis',
    detail:
      'Uses Adaption AI or Gemini 4 Hydrogen with structured JSON schemas to correlate signals, distinguish observed vs inferred psychological tactics, and generate safe actions.',
  },
];

export function HowItWorksView({ onOpenScanner }: { onOpenScanner: () => void }) {
  return (
    <div className="space-y-8">
      <div className="border-b border-[#383838] pb-5">
        <p className="text-sm font-medium text-[#FFD447] mb-1">Detection Architecture</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F0E8]">
          How TruthLens AI Works
        </h1>
        <p className="text-sm text-[#AAA9A6] mt-1">
          Transparent multi-stage verification paired with human-readable psychological explanations.
        </p>
      </div>

      {/* Pipeline Stages */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {STAGES.map((stage) => (
          <div
            key={stage.step}
            className="rounded-2xl border border-[#383838] bg-[#202020] p-6 space-y-2.5"
          >
            <div className="flex items-center gap-2.5">
              <span className="font-mono-tabular text-sm font-bold text-[#FF762E]">
                {stage.step}.
              </span>
              <h2 className="font-display text-lg font-semibold text-[#F4F0E8]">{stage.title}</h2>
            </div>
            <p className="text-sm text-[#AAA9A6] leading-relaxed">{stage.detail}</p>
          </div>
        ))}
      </div>

      {/* Why It's a Trap Philosophy */}
      <div className="rounded-2xl border border-[#383838] bg-[#181818] p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5 text-[#A78BFA]">
          <BrainCircuit className="h-5 w-5" />
          <h2 className="font-display text-xl font-bold text-[#F4F0E8]">
            Our Core Philosophy: Explain the Trap
          </h2>
        </div>
        <p className="text-sm text-[#AAA9A6] leading-relaxed">
          Simple risk labels tell you *what* might be dangerous, but they rarely teach you *how* a
          scammer engineered the message. TruthLens maps every applicable scan against six core
          manipulation tactics—Fear, Urgency, Fake Authority, Greed, Trust Manipulation, and Social
          Pressure—while keeping observed evidence separate from inferred intent.
        </p>
      </div>

      {/* Explicit Honesty & Boundaries */}
      <div className="rounded-2xl border border-[#383838] bg-[#202020] p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5 text-[#63DDA0]">
          <ShieldCheck className="h-5 w-5" />
          <h2 className="font-display text-xl font-bold text-[#F4F0E8]">
            What TruthLens Does — And What It Never Claims
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#F4F0E8] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#63DDA0]" />
              <span>Evidence-Grounded Checks</span>
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-sm text-[#AAA9A6] list-disc pl-5">
              <li>Extracts embedded links, UPI QR payment targets, and PDF text.</li>
              <li>Inspects lookalike domains and safe server-side redirect hops.</li>
              <li>Surfaces concrete text & formatting anomalies with clear confidence limits.</li>
            </ul>
          </div>
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#F4F0E8] flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#FFD447]" />
              <span>Honest Boundaries</span>
            </h3>
            <ul className="space-y-1.5 text-xs sm:text-sm text-[#AAA9A6] list-disc pl-5">
              <li>Never proves real-world bank settlement from a payment screenshot alone.</li>
              <li>Never assumes a website is safe solely because it uses HTTPS.</li>
              <li>
                Never submits cybercrime complaints automatically—guides you to{' '}
                <span className="text-[#F4F0E8]">cybercrime.gov.in</span> and{' '}
                <span className="font-mono-tabular text-[#FFD447]">1930</span>.
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-4 border-t border-[#383838] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#AAA9A6]">
            <Layers className="h-4 w-4 text-[#FF9A4D]" />
            <span>Dual-engine architecture supporting Adaption AI and Gemini 4 Hydrogen</span>
          </div>
          <button
            type="button"
            onClick={onOpenScanner}
            className="neon-gradient-btn rounded-xl px-5 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Try Universal Scanner
          </button>
        </div>
      </div>
    </div>
  );
}
