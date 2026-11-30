import { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  FileSearch,
  Globe,
  Mail,
  MessageSquareWarning,
  QrCode,
  ReceiptIndianRupee,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ScanContentType } from '../types/scan';
import { TruthLensLogo } from './TruthLensLogo';

export type AppPage =
  | 'landing'
  | 'dashboard'
  | 'scanner'
  | 'results'
  | 'history'
  | 'assistant'
  | 'how-it-works'
  | 'settings';

interface LandingPageProps {
  onNavigate: (page: AppPage, presetMode?: ScanContentType) => void;
  totalScans: number;
}

const HERO_IMAGE = '/src/assets/images/hero_truthlens_scanner_1795968057486.jpg';
const PRISM_IMAGE = '/src/assets/images/forensic_prism_visual_1795968058670.jpg';

const CAPABILITIES: Array<{
  mode: ScanContentType;
  title: string;
  description: string;
  span: string;
  icon: typeof MessageSquareWarning;
  accent: string;
}> = [
  {
    mode: 'message',
    title: 'Message Scanner',
    description:
      'Uncover OTP traps, KYC block threats, fake customer support, and urgency lures hidden inside WhatsApp and SMS texts.',
    span: 'lg:col-span-2',
    icon: MessageSquareWarning,
    accent: 'text-[#FF762E]',
  },
  {
    mode: 'payment_image',
    title: 'Fake Payment Screenshot Analysis',
    description:
      'Extract visible transaction details, spot layout or typography anomalies, and get clear bank-app verification steps.',
    span: 'lg:col-span-1',
    icon: ReceiptIndianRupee,
    accent: 'text-[#FFD447]',
  },
  {
    mode: 'url',
    title: 'Website Safety Checker',
    description:
      'Inspect domain structure, lookalike brand typos, punycode tricks, and safe redirect chains before you ever click.',
    span: 'lg:col-span-1',
    icon: Globe,
    accent: 'text-[#FF9A4D]',
  },
  {
    mode: 'qr',
    title: 'QR Code Scanner',
    description:
      'Decode QR matrices locally and inspect embedded web links or UPI payment requests without initiating a transaction.',
    span: 'lg:col-span-1',
    icon: QrCode,
    accent: 'text-[#63DDA0]',
  },
  {
    mode: 'document',
    title: 'Fake Job Offer Detection',
    description:
      'Catch registration fees, refundable laptop deposits, unrealistic salary promises, and unverified HR recruiter emails.',
    span: 'lg:col-span-1',
    icon: Briefcase,
    accent: 'text-[#A78BFA]',
  },
  {
    mode: 'email',
    title: 'Document & Email Analysis',
    description:
      'Parse PDFs and suspicious emails to separate observed red flags from inferred psychological manipulation tactics.',
    span: 'lg:col-span-2',
    icon: Mail,
    accent: 'text-[#FFD447]',
  },
];

export function LandingPage({ onNavigate, totalScans }: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [prismImgFailed, setPrismImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#101010] text-[#F4F0E8] relative overflow-x-hidden">
      {/* Subtle ambient grid */}
      <div className="pointer-events-none fixed inset-0 truthlens-grid-bg opacity-35" />

      {/* Top Navigation Bar: Strict 3-zone contract */}
      <header className="sticky top-0 z-40 border-b border-[#383838]/80 bg-[#101010]/88 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF762E] rounded-lg"
          >
            <TruthLensLogo size={34} animated />
            <span className="font-display text-lg font-bold tracking-tight text-[#F4F0E8]">
              TruthLens AI
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#AAA9A6]">
            <a
              href="#capabilities"
              className="hover:text-[#F4F0E8] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[#F4F0E8] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#trust"
              className="hover:text-[#F4F0E8] transition-colors whitespace-nowrap shrink-0"
            >
              Trust Model
            </a>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hover:text-[#F4F0E8] transition-colors whitespace-nowrap shrink-0"
            >
              Dashboard
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="neon-gradient-btn rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Scanning
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="mx-auto max-w-[1240px] px-6 pt-12 pb-20 lg:pt-20 lg:pb-28">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-[#FF9A4D] mb-4">
                TruthLens AI · Digital Safety Command Center
              </p>

              <h1
                className="font-display font-bold tracking-tight text-[#F4F0E8] leading-[1.06] mb-6"
                style={{ fontSize: 'clamp(2.5rem, 4.4vw, 4.1rem)', textWrap: 'balance' }}
              >
                See Beyond What You See.
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-[#AAA9A6] max-w-xl mb-8">
                AI-powered protection that helps you uncover suspicious messages, fake payment
                proofs, phishing links, and digital scams before they become your problem.
              </p>

              <div className="flex flex-wrap items-center gap-4 mb-10">
                <button
                  type="button"
                  onClick={() => onNavigate('scanner')}
                  className="neon-gradient-btn inline-flex items-center gap-2.5 rounded-xl px-6 py-3.5 text-sm sm:text-base font-semibold whitespace-nowrap cursor-pointer"
                >
                  <span>Start Scanning</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#383838] bg-[#181818] px-6 py-3.5 text-sm sm:text-base font-medium text-[#F4F0E8] hover:border-[#FF762E]/60 hover:bg-[#202020] transition-colors whitespace-nowrap"
                >
                  Explore How It Works
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-[#383838] pt-6">
                <div>
                  <p className="font-display text-lg font-semibold text-[#F4F0E8]">
                    6 Scan Channels
                  </p>
                  <p className="text-xs text-[#AAA9A6] mt-1">
                    SMS, email, links, QR, payment proofs, and PDFs
                  </p>
                </div>
                <div>
                  <p className="font-display text-lg font-semibold text-[#FFD447]">
                    Why It’s a Trap
                  </p>
                  <p className="text-xs text-[#AAA9A6] mt-1">
                    Maps urgency, fear, greed, and fake authority cues
                  </p>
                </div>
                <div>
                  <p className="font-display text-lg font-semibold text-[#63DDA0] tabular-nums">
                    {totalScans > 0 ? `${totalScans} Saved Reports` : 'Evidence-First'}
                  </p>
                  <p className="text-xs text-[#AAA9A6] mt-1">
                    Transparent limitations with zero fabricated scores
                  </p>
                </div>
              </div>
            </div>

            {/* Animated Futuristic Hero Illustration */}
            <div className="lg:col-span-6 flex items-stretch">
              <div className="relative w-full min-h-[360px] lg:min-h-[460px] overflow-hidden rounded-2xl border border-[#383838] bg-[#181818]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Futuristic optical security lens with orange and yellow scanning rings"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover opacity-90"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#181818] via-[#202020] to-[#101010]">
                    <TruthLensLogo size={140} animated />
                  </div>
                )}

                {/* Scrim for contrast */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101010]/90 via-transparent to-[#101010]/35" />

                {/* Rotating concentric SVG scanning rings overlay */}
                <svg
                  viewBox="0 0 400 400"
                  className="pointer-events-none absolute inset-0 m-auto h-[82%] w-[82%] opacity-60"
                  fill="none"
                  aria-hidden="true"
                >
                  <g className="origin-center animate-ring-slow">
                    <circle
                      cx="200"
                      cy="200"
                      r="165"
                      stroke="#FF762E"
                      strokeWidth="1.2"
                      strokeDasharray="16 12 4 12"
                    />
                  </g>
                  <g className="origin-center animate-ring-reverse">
                    <circle
                      cx="200"
                      cy="200"
                      r="132"
                      stroke="#FFD447"
                      strokeWidth="1"
                      strokeDasharray="8 10"
                    />
                  </g>
                </svg>

                {/* Animated horizontal scanner sweep line */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-16 animate-scan-sweep bg-gradient-to-b from-transparent via-[#FF762E]/20 to-transparent" />

                {/* Floating Threat Fragments */}
                <div className="absolute top-5 left-5 max-w-[235px] rounded-xl border border-[#FF525C]/40 bg-[#141414]/90 backdrop-blur-md p-3 animate-float-slow">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#FF525C]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>Observed Urgency Trap</span>
                  </div>
                  <p className="mt-1 font-mono-tabular text-[11px] text-[#F4F0E8]/90 leading-snug">
                    “KYC expired — account blocked in 15 mins. Verify now.”
                  </p>
                </div>

                <div className="absolute bottom-5 right-5 max-w-[250px] rounded-xl border border-[#FFD447]/40 bg-[#141414]/90 backdrop-blur-md p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#FFD447]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Safe Action Guidance</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#AAA9A6] leading-snug">
                    Never share OTP or click shortened links. Verify directly in your official bank app.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Highlights Bento Grid */}
        <section
          id="capabilities"
          className="mx-auto max-w-[1240px] border-t border-[#383838]/70 px-6 py-20"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <p className="text-sm font-medium text-[#FF9A4D] mb-2">Detection Capabilities</p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F0E8]"
                style={{ textWrap: 'balance' }}
              >
                Six forensic lenses for everyday digital threats
              </h2>
            </div>
            <p className="text-sm text-[#AAA9A6] max-w-md">
              Select any channel below to launch the Universal Scanner pre-configured for that threat type.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <button
                  key={cap.mode}
                  type="button"
                  onClick={() => onNavigate('scanner', cap.mode)}
                  className={`${cap.span} group text-left rounded-2xl border border-[#383838] bg-[#202020] p-6 transition-all duration-200 hover:border-[#FF762E]/70 hover:bg-[#242424] cursor-pointer flex flex-col justify-between min-h-[190px]`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#383838] bg-[#181818]">
                        <Icon className={`h-5 w-5 ${cap.accent}`} />
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#AAA9A6] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[#FFD447]" />
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[#F4F0E8] mb-2">
                      {cap.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#AAA9A6]">{cap.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="mx-auto max-w-[1240px] border-t border-[#383838]/70 px-6 py-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#383838] bg-[#181818]">
                {!prismImgFailed ? (
                  <img
                    src={PRISM_IMAGE}
                    alt="Dark forensic optical prism refracting amber and gold inspection beams"
                    referrerPolicy="no-referrer"
                    onError={() => setPrismImgFailed(true)}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="aspect-[4/3] flex items-center justify-center bg-[#181818]">
                    <FileSearch className="h-14 w-14 text-[#FF762E]" />
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-[#FFD447] mb-2">How TruthLens Works</p>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F0E8] mb-8"
                style={{ textWrap: 'balance' }}
              >
                Don’t just detect the threat. Explain the trap.
              </h2>

              <div className="space-y-6">
                <div className="flex gap-5 border-b border-[#383838] pb-6">
                  <span className="font-mono-tabular text-xl font-semibold text-[#FF762E] shrink-0">
                    01.
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F4F0E8]">
                      Upload or paste suspicious content
                    </h3>
                    <p className="mt-1 text-sm text-[#AAA9A6] leading-relaxed">
                      Drop a WhatsApp forward, email, URL, QR image, payment screenshot, or PDF job
                      offer letter into the Universal Scanner.
                    </p>
                  </div>
                </div>

                <div className="flex gap-5 border-b border-[#383838] pb-6">
                  <span className="font-mono-tabular text-xl font-semibold text-[#FF9A4D] shrink-0">
                    02.
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F4F0E8]">
                      TruthLens analyzes suspicious signals
                    </h3>
                    <p className="mt-1 text-sm text-[#AAA9A6] leading-relaxed">
                      Our multi-stage pipeline extracts QR payloads, PDF text, URL redirects, and
                      linguistic heuristics before running AI contextual and psychological analysis.
                    </p>
                  </div>
                </div>

                <div className="flex gap-5">
                  <span className="font-mono-tabular text-xl font-semibold text-[#FFD447] shrink-0">
                    03.
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F4F0E8]">
                      Get an explanation and safe next steps
                    </h3>
                    <p className="mt-1 text-sm text-[#AAA9A6] leading-relaxed">
                      Review observed evidence, understand the manipulation tactic in “Why It’s a
                      Trap”, copy a polite safe reply, or ask the AI Assistant in English or Hindi.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Trust & Evidence Transparency Section */}
        <section
          id="trust"
          className="mx-auto max-w-[1240px] border-t border-[#383838]/70 px-6 py-20"
        >
          <div className="rounded-2xl border border-[#383838] bg-[#181818] p-8 sm:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8">
                <p className="text-sm font-medium text-[#63DDA0] mb-2">
                  Honest Risk Assessment Standard
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F4F0E8] mb-3">
                  Evidence-backed guidance, never false certainty
                </h2>
                <p className="text-sm sm:text-base text-[#AAA9A6] leading-relaxed">
                  TruthLens AI provides risk assessments based strictly on visible text, extracted
                  metadata, and structural link checks—not guaranteed proof of fraud or real-world
                  identity verification. Payment confirmations must always be checked inside your
                  official bank or UPI app, and suspected financial fraud in India should be
                  reported promptly via <span className="text-[#F4F0E8] font-medium">cybercrime.gov.in</span> or helpline{' '}
                  <span className="font-mono-tabular text-[#FFD447] font-semibold">1930</span>.
                </p>
              </div>
              <div className="lg:col-span-4 flex lg:justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate('scanner')}
                  className="neon-gradient-btn rounded-xl px-6 py-3.5 text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  Open Universal Scanner
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#383838]/80 bg-[#101010] py-8 px-6">
        <div className="mx-auto flex max-w-[1240px] flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#AAA9A6]">
          <div className="flex items-center gap-2.5">
            <TruthLensLogo size={22} />
            <span className="font-medium text-[#F4F0E8]">TruthLens AI</span>
            <span aria-hidden="true">·</span>
            <span>See Beyond What You See.</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('how-it-works')}
              className="hover:text-[#F4F0E8] transition-colors cursor-pointer"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="hover:text-[#F4F0E8] transition-colors cursor-pointer"
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="hover:text-[#F4F0E8] transition-colors cursor-pointer"
            >
              Settings
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
