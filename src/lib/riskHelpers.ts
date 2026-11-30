import type { RiskLevel, ScanContentType } from '../types/scan';

export const CONTENT_TYPE_META: Record<
  ScanContentType,
  { label: string; shortLabel: string; description: string }
> = {
  message: {
    label: 'Message / SMS / WhatsApp',
    shortLabel: 'Message',
    description: 'Detect KYC threats, OTP traps, lottery lures, and impersonation texts.',
  },
  email: {
    label: 'Email',
    shortLabel: 'Email',
    description: 'Inspect phishing emails, spoofed support notices, and credential lures.',
  },
  url: {
    label: 'Website / URL',
    shortLabel: 'Website URL',
    description: 'Check domain lookalikes, punycode tricks, shorteners, and redirect chains.',
  },
  qr: {
    label: 'QR Code',
    shortLabel: 'QR Code',
    description: 'Decode QR payloads safely before opening links or payment requests.',
  },
  payment_image: {
    label: 'Payment Screenshot',
    shortLabel: 'Payment Proof',
    description: 'Extract transaction details and spot visual or formatting inconsistencies.',
  },
  document: {
    label: 'PDF / Job Offer Document',
    shortLabel: 'Document / Job',
    description: 'Inspect job offer letters and PDFs for advance fees or fake HR signals.',
  },
};

export function getRiskAppearance(level: RiskLevel): {
  colorHex: string;
  textClass: string;
  borderClass: string;
  bgClass: string;
  gaugeFraction: number;
} {
  switch (level) {
    case 'Critical Risk':
      return {
        colorHex: '#FF525C',
        textClass: 'text-[#FF525C]',
        borderClass: 'border-[#FF525C]/45',
        bgClass: 'bg-[#FF525C]/10',
        gaugeFraction: 0.94,
      };
    case 'High Risk':
      return {
        colorHex: '#FF762E',
        textClass: 'text-[#FF762E]',
        borderClass: 'border-[#FF762E]/45',
        bgClass: 'bg-[#FF762E]/10',
        gaugeFraction: 0.76,
      };
    case 'Medium Risk':
      return {
        colorHex: '#FFD447',
        textClass: 'text-[#FFD447]',
        borderClass: 'border-[#FFD447]/45',
        bgClass: 'bg-[#FFD447]/10',
        gaugeFraction: 0.52,
      };
    case 'Low Risk':
      return {
        colorHex: '#63DDA0',
        textClass: 'text-[#63DDA0]',
        borderClass: 'border-[#63DDA0]/45',
        bgClass: 'bg-[#63DDA0]/10',
        gaugeFraction: 0.2,
      };
    case 'Unable to Determine':
    default:
      return {
        colorHex: '#A78BFA',
        textClass: 'text-[#A78BFA]',
        borderClass: 'border-[#A78BFA]/45',
        bgClass: 'bg-[#A78BFA]/10',
        gaugeFraction: 0.08,
      };
  }
}

export function formatScanDate(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
