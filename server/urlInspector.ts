import dns from 'node:dns/promises';
import net from 'node:net';
import type { DetectedSignal, UrlInspectionResult } from '../src/types/scan.ts';

const SUSPICIOUS_TLDS = new Set([
  'xyz',
  'top',
  'click',
  'tk',
  'ml',
  'ga',
  'cf',
  'gq',
  'zip',
  'cfd',
  'icu',
  'buzz',
  'loan',
  'work',
  'rest',
]);

const URL_SHORTENERS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'rb.gy',
  'is.gd',
  'shorturl.at',
  'ow.ly',
  'rebrand.ly',
  'tiny.cc',
]);

const KNOWN_BRAND_TARGETS: Array<{ brand: string; officialDomains: string[]; keywords: string[] }> = [
  { brand: 'PayPal', officialDomains: ['paypal.com'], keywords: ['paypal', 'paypa1', 'paypai'] },
  { brand: 'Google', officialDomains: ['google.com', 'accounts.google.com'], keywords: ['google', 'g00gle', 'googie'] },
  { brand: 'Amazon', officialDomains: ['amazon.com', 'amazon.in'], keywords: ['amazon', 'amaz0n', 'arnazon'] },
  { brand: 'Microsoft', officialDomains: ['microsoft.com', 'live.com'], keywords: ['microsoft', 'micros0ft', 'rnicrosoft'] },
  { brand: 'Apple', officialDomains: ['apple.com', 'icloud.com'], keywords: ['apple', 'icloud', 'app1e'] },
  { brand: 'State Bank of India (SBI)', officialDomains: ['sbi.co.in', 'onlinesbi.sbi'], keywords: ['sbi', 'onlinesbi', 'yonosbi'] },
  { brand: 'HDFC Bank', officialDomains: ['hdfcbank.com'], keywords: ['hdfc', 'hdfcbank'] },
  { brand: 'ICICI Bank', officialDomains: ['icicibank.com'], keywords: ['icici', 'icicibank'] },
  { brand: 'Paytm', officialDomains: ['paytm.com'], keywords: ['paytm'] },
  { brand: 'PhonePe', officialDomains: ['phonepe.com'], keywords: ['phonepe'] },
  { brand: 'WhatsApp', officialDomains: ['whatsapp.com'], keywords: ['whatsapp', 'whatapp'] },
  { brand: 'India Post', officialDomains: ['indiapost.gov.in'], keywords: ['indiapost', 'india-post'] },
];

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(lower.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

type HostCheckStatus = 'safe' | 'private_or_local' | 'dns_unreachable' | 'dns_timeout';

async function checkHostSafety(hostname: string): Promise<HostCheckStatus> {
  const cleanHost = hostname.toLowerCase().trim();
  if (
    !cleanHost ||
    cleanHost === 'localhost' ||
    cleanHost.endsWith('.local') ||
    cleanHost.endsWith('.internal') ||
    cleanHost.endsWith('.localhost')
  ) {
    return 'private_or_local';
  }

  if (net.isIP(cleanHost)) {
    return isPrivateOrBlockedIp(cleanHost) ? 'private_or_local' : 'safe';
  }

  try {
    const records = await Promise.race([
      dns.lookup(cleanHost, { all: true }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS_TIMEOUT')), 1200),
      ),
    ]);
    if (records.length === 0) return 'dns_unreachable';
    return records.every((rec) => !isPrivateOrBlockedIp(rec.address)) ? 'safe' : 'private_or_local';
  } catch (err) {
    if (err instanceof Error && err.message === 'DNS_TIMEOUT') {
      return 'dns_timeout';
    }
    return 'dns_unreachable';
  }
}

export function normalizeUserUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}([/:?#].*)?$/.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function inspectUrlSafely(rawUrl: string): Promise<{
  inspection: UrlInspectionResult;
  signals: DetectedSignal[];
}> {
  const parsed = normalizeUserUrl(rawUrl);
  if (!parsed) {
    return {
      inspection: {
        normalizedUrl: rawUrl.trim(),
        hostname: 'invalid-or-non-http',
        protocol: 'unknown',
        isHttps: false,
        redirectsChecked: false,
        redirectChain: [],
        heuristicFlags: ['Invalid URL or unsupported non-HTTP(S) scheme'],
        limitationNote:
          'Redirect inspection was skipped because only valid http:// and https:// URLs can be inspected.',
      },
      signals: [
        {
          id: 'url-invalid-scheme',
          category: 'URL Structure',
          title: 'Invalid or non-web URL format',
          detail: `The submitted target ("${rawUrl.trim().slice(0, 120)}") is not a standard HTTP/HTTPS web URL.`,
          evidence: rawUrl.trim().slice(0, 120),
          severity: 'warning',
          source: 'observed_evidence',
        },
      ],
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  const isHttps = parsed.protocol === 'https:';
  const flags: string[] = [];
  const signals: DetectedSignal[] = [];
  let lookalikeTarget: string | undefined;

  if (!isHttps) {
    flags.push('Uses unencrypted HTTP instead of HTTPS');
    signals.push({
      id: 'url-no-https',
      category: 'Transport Security',
      title: 'Unencrypted HTTP link observed',
      detail: `The submitted URL "${parsed.toString()}" uses the unencrypted "http://" scheme rather than "https://", meaning traffic is not encrypted in transit.`,
      evidence: parsed.toString(),
      severity: 'warning',
      source: 'observed_evidence',
    });
  } else {
    signals.push({
      id: 'url-https-note',
      category: 'Transport Security',
      title: 'HTTPS scheme present (encryption ≠ legitimacy)',
      detail: `The URL "${parsed.toString()}" uses "https://" for transport encryption. HTTPS alone does not verify whether a site is trustworthy.`,
      evidence: `${parsed.protocol}//${hostname}`,
      severity: 'info',
      source: 'observed_evidence',
    });
  }

  if (parsed.username || parsed.password || rawUrl.includes('@')) {
    flags.push('Contains "@" credential or authority deception syntax');
    signals.push({
      id: 'url-at-symbol',
      category: 'Deceptive Syntax',
      title: 'URL contains "@" authority syntax',
      detail: `The URL "${parsed.toString()}" includes "@", a pattern that can display one domain before "@" while directing browsers to "${hostname}".`,
      evidence: parsed.toString(),
      severity: 'danger',
      source: 'deterministic',
    });
  }

  if (net.isIP(hostname)) {
    flags.push('Raw IP address used instead of domain name');
    signals.push({
      id: 'url-raw-ip',
      category: 'Domain Anomaly',
      title: 'Direct IP address host observed',
      detail: `The URL targets the raw IP address "${hostname}" instead of a named domain, a heuristic pattern frequently seen in unverified or suspicious links.`,
      evidence: hostname,
      severity: 'danger',
      source: 'deterministic',
    });
  }

  if (hostname.includes('xn--')) {
    flags.push('Punycode internationalized domain (possible homograph attack)');
    signals.push({
      id: 'url-punycode',
      category: 'Lookalike Risk',
      title: 'Punycode (xn--) domain detected',
      detail: `Hostname "${hostname}" contains the Punycode prefix "xn--", which can be used to render characters visually resembling another domain.`,
      evidence: hostname,
      severity: 'danger',
      source: 'deterministic',
    });
  }

  const labels = hostname.split('.').filter(Boolean);
  const tld = labels[labels.length - 1] || '';
  if (SUSPICIOUS_TLDS.has(tld)) {
    flags.push(`High-abuse top-level domain (.${tld})`);
    signals.push({
      id: 'url-suspicious-tld',
      category: 'Domain Pattern',
      title: `High-abuse top-level domain (.${tld})`,
      detail: `Hostname "${hostname}" uses the ".${tld}" top-level domain, which appears disproportionately in disposable scam campaigns (pattern heuristic, not proof of fraud).`,
      evidence: `.${tld} in ${hostname}`,
      severity: 'warning',
      source: 'deterministic',
    });
  }

  if (labels.length >= 4) {
    flags.push(`Deep subdomain nesting (${labels.length} domain labels)`);
    signals.push({
      id: 'url-deep-subdomains',
      category: 'URL Structure',
      title: 'Excessive subdomain depth',
      detail: `Hostname "${hostname}" contains ${labels.length} domain labels, a heuristic pattern sometimes used to place familiar words on the left of the actual root domain.`,
      evidence: hostname,
      severity: 'warning',
      source: 'deterministic',
    });
  }

  if (URL_SHORTENERS.has(hostname)) {
    flags.push(`URL shortener detected (${hostname})`);
    signals.push({
      id: 'url-shortener',
      category: 'Obfuscation',
      title: 'Shortened link masks final destination',
      detail: `Hostname "${hostname}" is a known URL shortener that obscures the underlying destination domain until resolved.`,
      evidence: hostname,
      severity: 'warning',
      source: 'deterministic',
    });
  }

  for (const target of KNOWN_BRAND_TARGETS) {
    const matchesOfficial = target.officialDomains.some(
      (official) => hostname === official || hostname.endsWith(`.${official}`),
    );
    const matchedKw = target.keywords.find((kw) => hostname.includes(kw));
    if (!matchesOfficial && matchedKw) {
      lookalikeTarget = target.brand;
      flags.push(`Possible brand impersonation of ${target.brand}`);
      signals.push({
        id: `url-brand-lookalike-${target.brand}`,
        category: 'Brand Lookalike',
        title: `Possible ${target.brand} lookalike domain`,
        detail: `Hostname "${hostname}" contains the brand keyword "${matchedKw}" referencing ${target.brand}, but does not match official domains (${target.officialDomains.join(', ')}).`,
        evidence: `${hostname} (keyword: "${matchedKw}")`,
        severity: 'danger',
        source: 'deterministic',
      });
      break;
    }
  }

  const suspiciousPathWords = ['kyc', 'verify', 'update-bank', 'claim-reward', 'login-secure', 'otp', 'refund', 'urgent'];
  const fullLower = `${hostname}${parsed.pathname}${parsed.search}`.toLowerCase();
  const matchedWords = suspiciousPathWords.filter((w) => fullLower.includes(w));
  if (matchedWords.length > 0) {
    flags.push(`Action-lure keywords in URL: ${matchedWords.join(', ')}`);
    signals.push({
      id: 'url-lure-keywords',
      category: 'URL Keyword Pattern',
      title: 'Action or verification keywords in URL',
      detail: `The URL "${hostname}${parsed.pathname}" contains keyword(s) "${matchedWords.join(', ')}". Alone this does not prove intent, though deceptive links often use verification or urgency terms.`,
      evidence: `${hostname}${parsed.pathname} (${matchedWords.join(', ')})`,
      severity: 'warning',
      source: 'deterministic',
    });
  }

  // Safe manual redirect trace with strict SSRF checks and 3.0s total deadline
  const redirectChain: string[] = [parsed.toString()];
  let redirectsChecked = false;
  let finalUrl: string | undefined;
  let limitationNote =
    'Only safe server-side HTTP HEAD redirect headers were checked; full webpage HTML, scripts, WHOIS registration age, and live threat-intelligence feeds were not inspected.';

  const deadline = Date.now() + 3000;
  const hostStatus = await checkHostSafety(hostname);
  if (hostStatus !== 'safe') {
    if (hostStatus === 'private_or_local') {
      limitationNote = `Redirect inspection was skipped because "${hostname}" resolves to a private, loopback, or internal network address.`;
    } else if (hostStatus === 'dns_timeout') {
      limitationNote = `Redirect inspection was skipped because DNS lookup for "${hostname}" timed out; live reachability and final destination are unverified.`;
    } else {
      limitationNote = `Redirect inspection could not complete because "${hostname}" did not resolve via DNS (host unreachable or non-existent); final destination is unverified.`;
    }
  } else {
    let currentUrl = parsed.toString();
    try {
      for (let hop = 0; hop < 2; hop += 1) {
        const remaining = deadline - Date.now();
        if (remaining <= 200) break;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), Math.min(1400, remaining));
        try {
          const resp = await fetch(currentUrl, {
            method: 'HEAD',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'TruthLens-SafeInspector/1.0',
            },
          });
          redirectsChecked = true;
          const location = resp.headers.get('location');
          if (resp.status >= 300 && resp.status < 400 && location) {
            const nextParsed = new URL(location, currentUrl);
            if (nextParsed.protocol !== 'http:' && nextParsed.protocol !== 'https:') {
              flags.push(`Redirected to non-web scheme (${nextParsed.protocol})`);
              break;
            }
            const nextStatus = await checkHostSafety(nextParsed.hostname);
            if (nextStatus !== 'safe') {
              flags.push('Redirect points to private, local, or unreachable network address');
              break;
            }
            redirectChain.push(nextParsed.toString());
            currentUrl = nextParsed.toString();
            finalUrl = currentUrl;
          } else {
            finalUrl = currentUrl;
            break;
          }
        } finally {
          clearTimeout(timer);
        }
      }

      if (redirectChain.length > 1) {
        const startHost = new URL(redirectChain[0]).hostname;
        const endHost = new URL(redirectChain[redirectChain.length - 1]).hostname;
        if (startHost !== endHost) {
          flags.push(`Cross-domain redirect from ${startHost} to ${endHost}`);
          signals.push({
            id: 'url-cross-domain-redirect',
            category: 'Redirect Behavior',
            title: 'Cross-domain redirect observed',
            detail: `The server-side HEAD check observed a redirect from "${startHost}" to "${endHost}" (${redirectChain.join(' -> ')}).`,
            evidence: redirectChain.join(' -> '),
            severity: 'warning',
            source: 'observed_evidence',
          });
        }
      }
    } catch {
      redirectsChecked = false;
      limitationNote = `Live HEAD redirect check for "${hostname}" timed out or was blocked by the remote server; final destination and live site behavior remain unverified.`;
    }
  }

  return {
    inspection: {
      normalizedUrl: parsed.toString(),
      hostname,
      protocol: parsed.protocol.replace(':', ''),
      isHttps,
      redirectsChecked,
      finalUrl,
      redirectChain,
      heuristicFlags: flags,
      lookalikeTarget,
      limitationNote,
    },
    signals,
  };
}
