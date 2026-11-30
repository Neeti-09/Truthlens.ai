import crypto from 'node:crypto';
import type {
  DetectedSignal,
  PreferredAiEngine,
  SafeStep,
  ScanContentType,
  ScanRecord,
  UrlInspectionResult,
} from '../src/types/scan.ts';
import { resolveAiProvider, runAiContextualAnalysis } from './aiAnalyzer.ts';
import {
  extractTextFromPdfBuffer,
  extractUpiDetailsFromPayload,
  extractUrlsFromText,
  runDeterministicTextHeuristics,
} from './heuristics.ts';
import { inspectUrlSafely } from './urlInspector.ts';

export interface ScanPipelineInput {
  contentType: ScanContentType;
  textInput?: string;
  urlInput?: string;
  qrPayload?: string;
  file?: {
    buffer: Buffer;
    originalname: string;
    mimetype: string;
    size: number;
  };
  preferredEngine: PreferredAiEngine;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ALLOWED_DOC_MIMES = new Set(['application/pdf', ...ALLOWED_IMAGE_MIMES]);
const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

export class ValidationError extends Error {
  statusCode: number;
  code: string;
  constructor(message: string, statusCode = 400, code = 'VALIDATION_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function executeScanPipeline(input: ScanPipelineInput): Promise<ScanRecord> {
  const { contentType, file, preferredEngine } = input;
  const trimmedText = (input.textInput || '').trim();
  const trimmedUrl = (input.urlInput || '').trim();
  const trimmedQr = (input.qrPayload || '').trim();

  // Stage 1: Strict input & file validation
  if (file) {
    if (file.size > MAX_FILE_BYTES) {
      throw new ValidationError('Uploaded file exceeds the 8 MB limit.', 400, 'FILE_TOO_LARGE');
    }
    if (contentType === 'payment_image' || contentType === 'qr') {
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
        throw new ValidationError(
          'Only PNG, JPG, JPEG, and WEBP image files are accepted for image/QR scans.',
          400,
          'UNSUPPORTED_FILE_TYPE',
        );
      }
    } else if (contentType === 'document') {
      if (!ALLOWED_DOC_MIMES.has(file.mimetype.toLowerCase())) {
        throw new ValidationError(
          'Documents accept PDF files or PNG/JPG/WEBP images only.',
          400,
          'UNSUPPORTED_FILE_TYPE',
        );
      }
    }
  }

  if (contentType === 'message' || contentType === 'email') {
    if (!trimmedText || trimmedText.length < 6) {
      throw new ValidationError('Please paste the full message or email text to analyze.');
    }
    if (trimmedText.length > 25000) {
      throw new ValidationError('Submitted text exceeds the 25,000 character limit.');
    }
  } else if (contentType === 'url') {
    if (!trimmedUrl) {
      throw new ValidationError('Please enter a website URL or link to inspect.');
    }
  } else if (contentType === 'qr') {
    if (!file && !trimmedQr) {
      throw new ValidationError('Please upload a QR code image or paste a decoded QR payload.');
    }
  } else if (contentType === 'payment_image') {
    if (!file) {
      throw new ValidationError('Please upload a payment screenshot image (PNG, JPG, or WEBP).');
    }
  } else if (contentType === 'document') {
    if (!file && !trimmedText) {
      throw new ValidationError('Please upload a PDF/image offer document or paste its text.');
    }
  }

  // Stage 2 & 3: Extraction (PDF text, QR payload, multimodal attachment prep)
  let extractedText = trimmedText;
  let fileData: { mimeType: string; base64: string } | undefined;
  const deterministicSignals: DetectedSignal[] = [];
  const extraLimitations: string[] = [];

  if (file) {
    const mime = file.mimetype.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.mimetype.toLowerCase();
    if (mime === 'application/pdf') {
      const pdfExtracted = await extractTextFromPdfBuffer(file.buffer);
      if (pdfExtracted.text) {
        extractedText = extractedText
          ? `${extractedText}\n\n${pdfExtracted.text}`
          : pdfExtracted.text;
      } else {
        extraLimitations.push(
          'No selectable text was found in this PDF (it may be a scanned image PDF). Visual document inspection was used where supported.',
        );
      }
      fileData = { mimeType: 'application/pdf', base64: file.buffer.toString('base64') };
    } else if (ALLOWED_IMAGE_MIMES.has(mime)) {
      fileData = { mimeType: mime, base64: file.buffer.toString('base64') };
    }
  }

  // Stage 4: URL & QR extraction + safe inspection
  let urlInspection: UrlInspectionResult | undefined;
  let indiaFinancialContext = false;

  if (contentType === 'url') {
    const res = await inspectUrlSafely(trimmedUrl);
    urlInspection = res.inspection;
    deterministicSignals.push(...res.signals);
    if (urlInspection.limitationNote) {
      extraLimitations.push(urlInspection.limitationNote);
    }
  } else if (contentType === 'qr') {
    if (!trimmedQr) {
      deterministicSignals.push({
        id: 'qr-decode-unavailable',
        category: 'QR Decoding',
        title: 'No clear QR matrix decoded locally',
        detail:
          'Local QR decoder could not detect a standard QR code in this image; AI visual inspection is reviewing the image.',
        severity: 'info',
        source: 'deterministic',
      });
    } else {
      const upiInfo = extractUpiDetailsFromPayload(trimmedQr);
      if (upiInfo.isUpi) {
        indiaFinancialContext = true;
        deterministicSignals.push({
          id: 'qr-upi-payment',
          category: 'UPI Payment QR',
          title: 'QR encodes a UPI payment request',
          detail: `Payee: ${upiInfo.payeeAddress || 'unspecified'}${upiInfo.payeeName ? ` (${upiInfo.payeeName})` : ''}${upiInfo.amount ? ` · Amount: ₹${upiInfo.amount}` : ''}. Remember: scanning a QR code sends money—you never scan a QR to receive money.`,
          severity: 'warning',
          source: 'deterministic',
        });
      } else if (/^https?:\/\//i.test(trimmedQr) || /^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmedQr)) {
        const res = await inspectUrlSafely(trimmedQr);
        urlInspection = res.inspection;
        deterministicSignals.push(...res.signals);
        if (urlInspection.limitationNote) {
          extraLimitations.push(urlInspection.limitationNote);
        }
      } else {
        deterministicSignals.push({
          id: 'qr-raw-text',
          category: 'QR Payload',
          title: 'QR contains non-URL text payload',
          detail: `Decoded content (${trimmedQr.slice(0, 120)}) is plain text or custom app data rather than a standard web link.`,
          severity: 'info',
          source: 'deterministic',
        });
      }
    }
  } else {
    const embeddedUrls = extractUrlsFromText(extractedText);
    if (embeddedUrls.length > 0) {
      const primaryUrl = embeddedUrls[0];
      const res = await inspectUrlSafely(primaryUrl);
      urlInspection = res.inspection;
      deterministicSignals.push(...res.signals);
      if (urlInspection.limitationNote) {
        extraLimitations.push(urlInspection.limitationNote);
      }
    }
  }

  // Stage 5: Deterministic text heuristics
  if (extractedText) {
    const heur = runDeterministicTextHeuristics(extractedText, contentType);
    deterministicSignals.push(...heur.signals);
    if (heur.indiaFinancialContext) {
      indiaFinancialContext = true;
    }
  }

  if (contentType === 'payment_image') {
    indiaFinancialContext = true;
    extraLimitations.push(
      'Screenshot pixels alone cannot prove or disprove bank settlement. Always verify actual credit inside your official bank or UPI app.',
    );
  }

  // Stage 6: Resolve AI provider (never fake a scan if unconfigured)
  const hasVisualNeed = Boolean(fileData && (contentType === 'payment_image' || !extractedText));
  const resolved = resolveAiProvider(preferredEngine, hasVisualNeed);
  if ('error' in resolved) {
    throw new ValidationError(resolved.error, 424, 'AI_NOT_CONFIGURED');
  }

  if (resolved.provider === 'adaption' && fileData && !extractedText && contentType === 'payment_image') {
    throw new ValidationError(
      'Payment screenshot analysis requires a multimodal vision model. Enable Gemini AI in Settings (or switch engine to Auto) to inspect screenshot visuals.',
      400,
      'MULTIMODAL_REQUIRED',
    );
  }

  // Stage 7: Contextual AI analysis
  const aiResult = await runAiContextualAnalysis({
    provider: resolved.provider,
    model: resolved.model,
    contentType,
    textContent: extractedText,
    qrPayload: trimmedQr || undefined,
    urlInspection,
    deterministicSignals,
    fileName: file?.originalname,
    fileData: resolved.provider === 'gemini' ? fileData : undefined,
  });

  // Stage 8: Evidence-integrity verification, sanitization & categorization
  const sanitizeAbsoluteClaims = (text: string): string =>
    text
      .replace(/\bconfirmed\s+(phishing|scam|fraud)(\s+attempt)?\b/gi, 'high-probability suspected $1$2')
      .replace(/\bproven\s+(phishing|scam|fraud)\b/gi, 'suspected $1')
      .replace(/\bdefinitely\s+(?:a\s+)?(phishing|scam|fraud|malicious)\b/gi, 'strongly indicative of $1')
      .replace(/\bguaranteed\s+(fraud|scam)\b/gi, 'suspected $1');

  const evidenceCorpus = [
    extractedText,
    trimmedQr,
    trimmedUrl,
    urlInspection?.normalizedUrl || '',
    urlInspection?.hostname || '',
    urlInspection?.finalUrl || '',
    urlInspection?.redirectChain.join(' ') || '',
    urlInspection?.heuristicFlags.join(' ') || '',
    urlInspection?.lookalikeTarget || '',
    aiResult.extractedTextFromVisual || '',
    aiResult.paymentDetails ? JSON.stringify(aiResult.paymentDetails) : '',
  ]
    .join('\n')
    .toLowerCase();

  const hasTextOtpEvidence = /\b(otp|one[\s-]?time[\s-]?password|cvv|upi\s*pin|mpin)\b/i.test(
    evidenceCorpus,
  );
  const hasTextCredentialEvidence =
    /\b(password|passcode|login|sign[\s-]?in|credential|otp|pin|cvv|pan\b|aadhaar|kyc|bank\s*detail|account\s*detail)\b/i.test(
      evidenceCorpus,
    );

  const isEvidenceAnchored = (evidenceStr: string): boolean => {
    const clean = evidenceStr.trim().toLowerCase();
    if (!clean) return false;
    if (evidenceCorpus.includes(clean)) return true;
    const tokens = clean
      .replace(/[^a-z0-9.\-_/]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    if (tokens.length === 0) return false;
    const matched = tokens.filter((t) => evidenceCorpus.includes(t));
    return matched.length / tokens.length >= 0.6;
  };

  const verifiedAiSignals: DetectedSignal[] = [];
  for (const s of aiResult.observedSignals) {
    const combined = `${s.title} ${s.detail}`;
    if (/\b(otp|one[\s-]?time[\s-]?password|cvv|upi\s*pin|mpin)\b/i.test(combined) && !hasTextOtpEvidence) {
      continue;
    }
    if (
      /\b(credential\s*(theft|harvesting)|steal\s*(your\s*)?(password|credential|login)|password\s*(request|harvesting|theft))\b/i.test(
        combined,
      ) &&
      !hasTextCredentialEvidence
    ) {
      continue;
    }
    if (
      /\b(redirect(s|ed|ing)?\s+to|multi-hop|redirect\s+chain\s+detected)\b/i.test(combined) &&
      (!urlInspection || !urlInspection.redirectsChecked || urlInspection.redirectChain.length <= 1)
    ) {
      continue;
    }
    if (
      /\b(whois|newly\s*registered|registered\s+\d+\s+days?\s+ago|domain\s+age|blacklist(ed)?|blocklist(ed)?|threat\s*feed)\b/i.test(
        combined,
      ) &&
      !/\b(whois|blacklist|blocklist|domain\s+age)\b/i.test(extractedText)
    ) {
      continue;
    }

    const evidenceRef = (s.evidence || '').trim();
    if (!isEvidenceAnchored(evidenceRef)) {
      continue;
    }

    // Avoid duplicating a deterministic signal with the exact same title and evidence
    const isDuplicateDeterministic = deterministicSignals.some(
      (ds) =>
        ds.title.toLowerCase() === s.title.toLowerCase() &&
        (ds.evidence || '').toLowerCase() === evidenceRef.toLowerCase(),
    );
    if (isDuplicateDeterministic) {
      continue;
    }

    const cleanDetail = sanitizeAbsoluteClaims(s.detail);
    const hasEvidenceInDetail = cleanDetail.toLowerCase().includes(evidenceRef.toLowerCase());
    const infersIntent = /\b(impersonat|mimic|designed to|attempt to|intent|panic|lure|deceptive)\b/i.test(
      `${s.title} ${cleanDetail}`,
    );
    const resolvedSource =
      s.signalType === 'ai_inference' || infersIntent ? 'ai_inference' : 'observed_evidence';

    verifiedAiSignals.push({
      id: `ai-sig-${verifiedAiSignals.length + 1}`,
      category: s.category,
      title: sanitizeAbsoluteClaims(s.title),
      detail: hasEvidenceInDetail ? cleanDetail : `${cleanDetail} (Evidence: "${evidenceRef}")`,
      evidence: evidenceRef,
      severity: s.severity,
      source: resolvedSource,
    });
  }

  // Explicit unverified boundary signals so Observed / Heuristic / AI Inference / Unverified are distinct
  const unverifiedSignals: DetectedSignal[] = [];
  if (urlInspection) {
    if (!urlInspection.redirectsChecked) {
      unverifiedSignals.push({
        id: 'unverified-url-redirects',
        category: 'Unverified Target',
        title: 'Live link reachability and redirects unverified',
        detail:
          urlInspection.limitationNote ||
          `Redirect inspection was skipped or unreachable for "${urlInspection.hostname}".`,
        evidence: urlInspection.normalizedUrl,
        severity: 'info',
        source: 'unverified',
      });
    } else {
      unverifiedSignals.push({
        id: 'unverified-webpage-body',
        category: 'Unverified Webpage Content',
        title: 'Live webpage body & domain reputation not inspected',
        detail: `Server-side inspection checked HTTP HEAD headers only (${urlInspection.redirectChain.length} hop(s)) on "${urlInspection.hostname}". Live webpage HTML/scripts, WHOIS age, and external reputation feeds remain unverified.`,
        evidence: urlInspection.normalizedUrl,
        severity: 'info',
        source: 'unverified',
      });
    }
  }

  if (contentType === 'message' || contentType === 'email') {
    unverifiedSignals.push({
      id: 'unverified-sender-identity',
      category: 'Unverified Sender',
      title: 'Sender identity & carrier/mail headers unverified',
      detail:
        'Phone carrier ownership, sender reputation, and email SPF/DKIM authentication could not be verified from pasted text alone.',
      severity: 'info',
      source: 'unverified',
    });
  } else if (contentType === 'payment_image') {
    unverifiedSignals.push({
      id: 'unverified-bank-settlement',
      category: 'Unverified Settlement',
      title: 'Actual bank/UPI settlement unverified',
      detail:
        'Image inspection cannot verify banking ledger settlement; confirm actual balance credit directly inside your official bank or UPI app.',
      severity: 'info',
      source: 'unverified',
    });
  }

  const mergedSignals: DetectedSignal[] = [
    ...deterministicSignals,
    ...verifiedAiSignals,
    ...unverifiedSignals,
  ];

  // Ground psychological tactics
  const verifiedTactics = aiResult.psychologicalTactics.map((tac) => {
    const cleanExp = sanitizeAbsoluteClaims(tac.explanation);
    const quote = tac.quoteOrTrigger?.trim();
    if (tac.basis === 'observed' && (!quote || !isEvidenceAnchored(quote))) {
      return {
        ...tac,
        basis: 'inferred' as const,
        explanation: cleanExp,
        quoteOrTrigger: undefined,
      };
    }
    return {
      ...tac,
      explanation: cleanExp,
      quoteOrTrigger: quote && isEvidenceAnchored(quote) ? quote : undefined,
    };
  });

  // Calibrate riskScore <-> riskLevel and keep Confidence strictly separate
  const dangerCount = [...deterministicSignals, ...verifiedAiSignals].filter(
    (s) => s.severity === 'danger',
  ).length;
  const warningCount = [...deterministicSignals, ...verifiedAiSignals].filter(
    (s) => s.severity === 'warning',
  ).length;

  let calibratedRiskLevel = aiResult.riskLevel;
  if (
    dangerCount === 0 &&
    warningCount <= 3 &&
    (calibratedRiskLevel === 'High Risk' || calibratedRiskLevel === 'Critical Risk')
  ) {
    calibratedRiskLevel = warningCount > 0 ? 'Medium Risk' : 'Low Risk';
  }

  let calibratedRiskScore = aiResult.riskScore;
  if (calibratedRiskLevel === 'Unable to Determine') {
    calibratedRiskScore = null;
  } else {
    const fallbackByLevel: Record<Exclude<typeof calibratedRiskLevel, 'Unable to Determine'>, number> = {
      'Low Risk': 10,
      'Medium Risk': 42,
      'High Risk': 70,
      'Critical Risk': 90,
    };
    const rawScore = calibratedRiskScore ?? fallbackByLevel[calibratedRiskLevel];
    if (calibratedRiskLevel === 'Low Risk') {
      calibratedRiskScore = Math.max(0, Math.min(24, rawScore));
    } else if (calibratedRiskLevel === 'Medium Risk') {
      calibratedRiskScore = Math.max(25, Math.min(54, rawScore));
    } else if (calibratedRiskLevel === 'High Risk') {
      calibratedRiskScore = Math.max(55, Math.min(79, rawScore));
    } else if (calibratedRiskLevel === 'Critical Risk') {
      calibratedRiskScore = Math.max(80, Math.min(100, rawScore));
    }
  }

  let calibratedConfidence = aiResult.confidence;
  if (calibratedRiskLevel === 'Unable to Determine') {
    calibratedConfidence = 'Low';
  } else if (
    (urlInspection && !urlInspection.redirectsChecked) ||
    (contentType === 'url' && urlInspection?.redirectsChecked && calibratedRiskLevel === 'Low Risk') ||
    contentType === 'payment_image'
  ) {
    if (calibratedConfidence === 'High') {
      calibratedConfidence = 'Moderate';
    }
  }

  // Stage 9: Enforce guardrails on Safe Next Steps & Limitations
  let safeNextSteps: SafeStep[] = [...aiResult.safeNextSteps];
  if (calibratedRiskLevel === 'Low Risk') {
    safeNextSteps = safeNextSteps.filter(
      (s) => s.priority !== 'report' && !/1930|cybercrime\.gov\.in/i.test(`${s.title} ${s.description}`),
    );
  } else if (calibratedRiskLevel === 'Medium Risk' && dangerCount === 0) {
    safeNextSteps = safeNextSteps.filter((s) => s.priority !== 'report');
  }

  if (
    contentType === 'payment_image' &&
    !safeNextSteps.some((s) => /bank|upi app|statement/i.test(`${s.title} ${s.description}`))
  ) {
    safeNextSteps.unshift({
      title: 'Verify directly inside your bank or UPI app',
      description:
        'Open your official bank or UPI application independently and confirm whether the funds actually settled in your transaction history before releasing goods or money.',
      priority: 'immediate',
    });
  }

  if (
    indiaFinancialContext &&
    (calibratedRiskLevel === 'High Risk' ||
      calibratedRiskLevel === 'Critical Risk' ||
      calibratedRiskLevel === 'Medium Risk') &&
    !safeNextSteps.some((s) => /1930|cybercrime\.gov\.in/i.test(`${s.title} ${s.description}`))
  ) {
    safeNextSteps.push({
      title: 'Report suspected financial fraud promptly (India)',
      description:
        'If anyone clicked the link, shared details, or lost money, contact your bank or UPI provider immediately, call the National Cybercrime Helpline 1930, and file a report on cybercrime.gov.in.',
      priority: 'report',
    });
  }

  const confidenceNote =
    calibratedConfidence === 'Moderate' && urlInspection && !urlInspection.redirectsChecked
      ? `Confidence is Moderate (separate from risk severity) because live destination/redirect verification could not complete for "${urlInspection.hostname}".`
      : null;

  const filteredAiLimitations = aiResult.limitations.filter(
    (lim) => !(!hasTextOtpEvidence && /\botp\b/i.test(lim)),
  );

  const allLimitations = Array.from(
    new Set([
      ...extraLimitations,
      ...(confidenceNote ? [confidenceNote] : []),
      ...filteredAiLimitations,
      'TruthLens AI provides an evidence-based risk assessment from submitted inputs, not legal proof or guaranteed fraud confirmation.',
    ]),
  );

  const inputPreview =
    trimmedUrl ||
    trimmedQr ||
    (file ? `${file.originalname}${extractedText ? ` — ${extractedText.slice(0, 110)}` : ''}` : '') ||
    trimmedText.slice(0, 140);

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    contentType,
    inputPreview: inputPreview || 'Submitted content',
    fileName: file?.originalname,
    fileSize: file?.size,
    extractedText: (aiResult.extractedTextFromVisual || extractedText || '').slice(0, 4000) || undefined,
    qrPayload: trimmedQr || undefined,
    urlInspection,
    paymentDetails: aiResult.paymentDetails,
    riskLevel: calibratedRiskLevel,
    riskScore: calibratedRiskScore,
    confidence: calibratedConfidence,
    summary: sanitizeAbsoluteClaims(aiResult.summary),
    signals: mergedSignals,
    psychologicalTactics: verifiedTactics,
    safeNextSteps,
    safeReplySuggestions: contentType === 'url' ? [] : aiResult.safeReplySuggestions,
    limitations: allLimitations,
    aiEngine: {
      provider: resolved.provider,
      model: resolved.model,
    },
  };
}
