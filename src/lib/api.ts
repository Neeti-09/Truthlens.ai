import type {
  AssistantMessage,
  ConfigStatus,
  ScanContentType,
  ScanRecord,
  ScanStats,
  UserSettings,
} from '../types/scan';

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      credentials: 'same-origin',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'The analysis request timed out. The AI provider may be temporarily busy—please retry.',
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

async function readJsonResponse<T>(res: Response): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();

  if (!contentType.includes('application/json')) {
    const trimmed = rawText.trim().slice(0, 140);
    if (trimmed.toLowerCase().startsWith('<!doctype') || trimmed.toLowerCase().startsWith('<html')) {
      throw new Error(
        `Server returned an HTML page instead of JSON (HTTP ${res.status}). Ensure the API server is running and the endpoint is reachable.`,
      );
    }
    throw new Error(
      `Unexpected non-JSON response from server (HTTP ${res.status}${contentType ? `, ${contentType}` : ''}).`,
    );
  }

  let parsed: unknown;
  try {
    parsed = rawText ? JSON.parse(rawText) : {};
  } catch {
    throw new Error(`Invalid JSON received from server (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errObj = (typeof parsed === 'object' && parsed !== null ? parsed : {}) as {
      error?: string;
      message?: string;
    };
    throw new Error(errObj.error || errObj.message || `Request failed (${res.status})`);
  }

  return parsed as T;
}

export async function fetchConfigStatus(): Promise<ConfigStatus> {
  const res = await fetchWithTimeout(
    '/api/config-status',
    { headers: { Accept: 'application/json' } },
    15000,
  );
  return readJsonResponse<ConfigStatus>(res);
}

export async function fetchSettings(): Promise<UserSettings> {
  const res = await fetchWithTimeout(
    '/api/settings',
    { headers: { Accept: 'application/json' } },
    15000,
  );
  return readJsonResponse<UserSettings>(res);
}

export async function saveSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const res = await fetchWithTimeout(
    '/api/settings',
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(partial),
    },
    15000,
  );
  return readJsonResponse<UserSettings>(res);
}

export async function fetchScans(): Promise<{ scans: ScanRecord[]; stats: ScanStats }> {
  const res = await fetchWithTimeout(
    '/api/scans',
    { headers: { Accept: 'application/json' } },
    15000,
  );
  return readJsonResponse<{ scans: ScanRecord[]; stats: ScanStats }>(res);
}

export async function deleteScan(id: string): Promise<{ deleted: boolean; stats: ScanStats }> {
  const res = await fetchWithTimeout(
    `/api/scans/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    },
    15000,
  );
  return readJsonResponse<{ deleted: boolean; stats: ScanStats }>(res);
}

export async function clearScans(): Promise<{ cleared: boolean; stats: ScanStats }> {
  const res = await fetchWithTimeout(
    '/api/scans',
    {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    },
    15000,
  );
  return readJsonResponse<{ cleared: boolean; stats: ScanStats }>(res);
}

export async function submitScan(params: {
  contentType: ScanContentType;
  textInput?: string;
  urlInput?: string;
  qrPayload?: string;
  file?: File | null;
}): Promise<ScanRecord> {
  const formData = new FormData();
  formData.append('contentType', params.contentType);
  if (params.textInput) formData.append('textInput', params.textInput);
  if (params.urlInput) formData.append('urlInput', params.urlInput);
  if (params.qrPayload) formData.append('qrPayload', params.qrPayload);
  if (params.file) formData.append('file', params.file);

  const res = await fetchWithTimeout(
    '/api/scan',
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData,
    },
    65000,
  );
  return readJsonResponse<ScanRecord>(res);
}

export async function sendAssistantMessage(params: {
  message: string;
  language: 'en' | 'hi';
  scanId?: string;
  history: AssistantMessage[];
}): Promise<{ reply: string; provider: 'adaption' | 'gemini'; model: string }> {
  const res = await fetchWithTimeout(
    '/api/assistant',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    },
    50000,
  );
  return readJsonResponse<{ reply: string; provider: 'adaption' | 'gemini'; model: string }>(res);
}
