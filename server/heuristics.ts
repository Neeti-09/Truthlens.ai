import type { DetectedSignal, ScanContentType } from '../src/types/scan.ts';

export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<{
  text: string;
  pageCount: number;
  extractionError?: string;
}> {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
      useSystemFonts: true,
    });
    const doc = await loadingTask.promise;
    const pages: string[] = [];
    const maxPages = Math.min(doc.numPages, 15);
    for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
        .join(' ');
      if (pageText.trim()) {
        pages.push(pageText.trim());
      }
    }
    return {
      text: pages.join('\n\n').trim(),
      pageCount: doc.numPages,
    };
  } catch (err) {
    return {
      text: '',
      pageCount: 0,
      extractionError: err instanceof Error ? err.message : 'PDF text extraction failed',
    };
  }
}

export function extractUrlsFromText(text: string): string[] {
  const httpMatches = text.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
  const cleanedHttp = httpMatches.map((u) => u.replace(/[.,;!?]+$/, ''));

  // Also catch schemeless links with explicit path (e.g. sbi-kyc.xyz/login or bit.ly/3abc) without catching email addresses
  const bareMatches: string[] = [];
  const bareRegex =
    /(?:^|[\s(])((?:bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|is\.gd|shorturl\.at|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:xyz|top|click|tk|ml|ga|cf|gq|zip|cfd|icu|buzz|com|in|co\.in|org|net|info))\/[^\s<>"')\]]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = bareRegex.exec(text)) !== null) {
    const candidate = match[1].replace(/[.,;!?]+$/, '');
    const matchStart = match.index + match[0].indexOf(match[1]);
    const prevChar = matchStart > 0 ? text[matchStart - 1] : '';
    if (prevChar !== '@' && !/^https?:\/\//i.test(candidate)) {
      bareMatches.push(`https://${candidate}`);
    }
  }

  return Array.from(new Set([...cleanedHttp, ...bareMatches])).slice(0, 8);
}

export function extractUpiDetailsFromPayload(payload: string): {
  isUpi: boolean;
  payeeAddress?: string;
  payeeName?: string;
  amount?: string;
} {
  if (!payload.toLowerCase().startsWith('upi://pay')) {
    return { isUpi: false };
  }
  try {
    const parsed = new URL(payload);
    return {
      isUpi: true,
      payeeAddress: parsed.searchParams.get('pa') || undefined,
      payeeName: parsed.searchParams.get('pn') || undefined,
      amount: parsed.searchParams.get('am') || undefined,
    };
  } catch {
    return { isUpi: true };
  }
}

export function runDeterministicTextHeuristics(
  text: string,
  contentType: ScanContentType,
): { signals: DetectedSignal[]; indiaFinancialContext: boolean } {
  const lower = text.toLowerCase();
  const signals: DetectedSignal[] = [];

  const defensiveOtpNotice =
    /\b(never|do\s+not|don't|does\s+not|won't|will\s+never)\s+(ask|request|share|disclose|enter)\b[^.\n]{0,40}\b(otp|pin|cvv|password)\b/i.test(
      text,
    );

  const otpActionMatch =
    text.match(
      /\b(?:confirm|share|send|enter|submit|provide|verify|tell|type)\b[^.\n]{0,25}\b(?:otp|one[\s-]?time[\s-]?password|cvv|upi\s*pin|mpin|pin\s*number)\b|\b(?:otp|one[\s-]?time[\s-]?password|cvv|upi\s*pin|mpin)\b[^.\n]{0,25}\b(?:sent\s+to|required|immediately|here|now)\b/i,
    ) ||
    text.match(
      /\b(?:update|verify|submit|enter|confirm|share)\b[^.\n]{0,20}\b(?:pan|aadhaar|password|passcode)\b/i,
    );
  if (otpActionMatch && !defensiveOtpNotice) {
    const snippet = otpActionMatch[0].trim();
    signals.push({
      id: 'heur-otp-pin',
      category: 'Credential / Code Request',
      title: 'Requests OTP, PIN, PAN, or verification code',
      detail: `The submitted text includes "${snippet}". Legitimate banks and support teams do not ask users to submit OTPs, PINs, or CVVs via external links or chats.`,
      evidence: snippet,
      severity: 'danger',
      source: 'deterministic',
    });
  }

  const kycMatch = text.match(
    /\b(?:(?:kyc|pan)\s*(?:has\s*)?(?:expired|suspended|update|pending|blocked)|(?:bank\s*)?account\s*(?:will\s*be\s*)?(?:blocked|suspended|frozen|deactivated)|sim\s*(?:will\s*be\s*)?block(?:ed)?)\b/i,
  );
  if (kycMatch) {
    const snippet = kycMatch[0].trim();
    signals.push({
      id: 'heur-kyc-threat',
      category: 'Account Suspension Lure',
      title: 'KYC expiry or account-block warning detected',
      detail: `Matched phrase "${snippet}". Suspension or KYC-expiry warnings combined with external links are a common social-engineering pattern.`,
      evidence: snippet,
      severity: 'danger',
      source: 'deterministic',
    });
  }

  const urgencyMatch = text.match(
    /\b(?:within\s*\d+\s*(?:min|minute|minutes|hour|hours)|urgent|immediately|act\s*now|expires\s*today|expired\s*today|last\s*chance|final\s*notice)\b/i,
  );
  if (urgencyMatch) {
    const snippet = urgencyMatch[0].trim();
    signals.push({
      id: 'heur-urgency',
      category: 'Urgency Pressure',
      title: 'Artificial deadline or high-urgency phrasing',
      detail: `Matched urgency phrase "${snippet}", which pressures the recipient to act before checking through official channels.`,
      evidence: snippet,
      severity: 'warning',
      source: 'deterministic',
    });
  }

  const prizeMatch = text.match(
    /\b(?:lottery|winner|won\s*(?:rs|inr|\$|usd|prize|reward)|claim\s*(?:your\s*)?(?:prize|reward|cashback|bonus)|lucky\s*draw)\b/i,
  );
  if (prizeMatch) {
    const snippet = prizeMatch[0].trim();
    signals.push({
      id: 'heur-prize-lure',
      category: 'Reward / Lottery Trap',
      title: 'Unsolicited prize, cashback, or lottery claim',
      detail: `Matched reward phrase "${snippet}". Unexpected prize claims are frequently paired with advance-fee or QR/UPI traps.`,
      evidence: snippet,
      severity: 'danger',
      source: 'deterministic',
    });
  }

  const jobFeeMatch = text.match(
    /\b(?:registration\s*fee|security\s*deposit|training\s*fee|joining\s*fee|refundable\s*deposit|laptop\s*deposit|pay\s*to\s*confirm)\b/i,
  );
  if (jobFeeMatch) {
    const snippet = jobFeeMatch[0].trim();
    signals.push({
      id: 'heur-job-fee',
      category: 'Advance-Fee Demand',
      title: 'Requests upfront registration or security fee',
      detail: `Matched fee phrase "${snippet}". Asking candidates to pay upfront registration, training, or equipment deposits is a classic advance-fee job scam indicator.`,
      evidence: snippet,
      severity: 'danger',
      source: 'deterministic',
    });
  }

  const emailMatch = text.match(
    /\b[a-z0-9._%+-]+@(?:gmail\.com|yahoo\.com|hotmail\.com|outlook\.com|rediffmail\.com)\b/i,
  );
  const hasFreeEmailRecruiter =
    (contentType === 'document' || contentType === 'email') &&
    Boolean(emailMatch) &&
    /\b(hr|recruit|offer\s*letter|appointment|interview|salary|ctc)\b/i.test(text);
  if (hasFreeEmailRecruiter && emailMatch) {
    const snippet = emailMatch[0].trim();
    signals.push({
      id: 'heur-free-email-hr',
      category: 'Identity Mismatch',
      title: 'Recruitment text uses free webmail address',
      detail: `Found personal webmail address "${snippet}" in a recruitment/HR context instead of an official corporate domain.`,
      evidence: snippet,
      severity: 'warning',
      source: 'deterministic',
    });
  }

  if (contentType === 'email') {
    const fromBrandFreeMatch = text.match(
      /from:\s*[^\n<]*\b(bank|sbi|hdfc|icici|paypal|amazon|apple|microsoft|support|billing|security|payroll|hr)\b[^\n<]*<([a-z0-9._%+-]+@(?:gmail\.com|yahoo\.com|hotmail\.com|outlook\.com|rediffmail\.com))>/i,
    );
    if (fromBrandFreeMatch) {
      const snippet = fromBrandFreeMatch[0].trim().slice(0, 120);
      signals.push({
        id: 'heur-email-free-brand-sender',
        category: 'Sender Mismatch',
        title: 'Official-sounding sender uses free webmail address',
        detail: `The email header "${snippet}" pairs a corporate or support name with a public webmail address rather than an official organization domain.`,
        evidence: snippet,
        severity: 'danger',
        source: 'deterministic',
      });
    }

    const fromDomainMatch = text.match(/from:[^\n]*@([a-z0-9.-]+\.[a-z]{2,})/i);
    const replyToDomainMatch = text.match(/reply-to:[^\n]*@([a-z0-9.-]+\.[a-z]{2,})/i);
    if (
      fromDomainMatch &&
      replyToDomainMatch &&
      fromDomainMatch[1].toLowerCase() !== replyToDomainMatch[1].toLowerCase()
    ) {
      const snippet = `${fromDomainMatch[0].trim()} | ${replyToDomainMatch[0].trim()}`.slice(0, 140);
      signals.push({
        id: 'heur-email-replyto-mismatch',
        category: 'Header Anomaly',
        title: 'From and Reply-To email domains do not match',
        detail: `The email displays sender domain "${fromDomainMatch[1]}" while directing replies to "${replyToDomainMatch[1]}".`,
        evidence: snippet,
        severity: 'warning',
        source: 'deterministic',
      });
    }
  }

  const indiaFinancialContext =
    /\b(upi|paytm|phonepe|gpay|google\s*pay|bhim|inr|rs\.?|₹|aadhaar|pan\b|pan\s*card|sbi|yono|hdfc|icici|axis\s*bank|rbi|npci|neft|imps|rtgs)\b/i.test(
      lower,
    );

  return { signals, indiaFinancialContext };
}
