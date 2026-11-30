import fs from 'fs';
import path from 'path';
import type {
  ScanContentType,
  ScanRecord,
  ScanStats,
  UserSettings,
} from '../src/types/scan.ts';

interface StoreData {
  scans: ScanRecord[];
  settings: UserSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'truthlens-store.json');

const DEFAULT_SETTINGS: UserSettings = {
  displayName: 'Safety Operator',
  assistantLanguage: 'en',
  preferredEngine: 'auto',
};

const DEFAULT_STORE: StoreData = {
  scans: [],
  settings: DEFAULT_SETTINGS,
};

let writeQueue: Promise<void> = Promise.resolve();

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    fs.writeFileSync(STORE_FILE, JSON.stringify(DEFAULT_STORE, null, 2), 'utf-8');
  }
}

function readStoreSync(): StoreData {
  ensureStoreFile();
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      scans: Array.isArray(parsed.scans) ? parsed.scans : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return { scans: [], settings: { ...DEFAULT_SETTINGS } };
  }
}

function enqueueWrite(data: StoreData): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    ensureStoreFile();
    const tmpFile = `${STORE_FILE}.${Date.now()}.tmp`;
    await fs.promises.writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    await fs.promises.rename(tmpFile, STORE_FILE);
  });
  return writeQueue;
}

export function getAllScans(): ScanRecord[] {
  const store = readStoreSync();
  return [...store.scans].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function getScanById(id: string): ScanRecord | undefined {
  const store = readStoreSync();
  return store.scans.find((s) => s.id === id);
}

export async function saveScan(record: ScanRecord): Promise<ScanRecord> {
  const store = readStoreSync();
  store.scans = [record, ...store.scans.filter((s) => s.id !== record.id)].slice(0, 200);
  await enqueueWrite(store);
  return record;
}

export async function deleteScanById(id: string): Promise<boolean> {
  const store = readStoreSync();
  const initialLen = store.scans.length;
  store.scans = store.scans.filter((s) => s.id !== id);
  if (store.scans.length === initialLen) return false;
  await enqueueWrite(store);
  return true;
}

export async function clearAllScans(): Promise<void> {
  const store = readStoreSync();
  store.scans = [];
  await enqueueWrite(store);
}

export function computeScanStats(scans: ScanRecord[]): ScanStats {
  const byContentType: Record<ScanContentType, number> = {
    message: 0,
    email: 0,
    url: 0,
    qr: 0,
    payment_image: 0,
    document: 0,
  };

  let highOrCriticalCount = 0;
  let mediumCount = 0;
  let lowCount = 0;
  let unableCount = 0;

  for (const scan of scans) {
    if (scan.contentType in byContentType) {
      byContentType[scan.contentType] += 1;
    }
    if (scan.riskLevel === 'High Risk' || scan.riskLevel === 'Critical Risk') {
      highOrCriticalCount += 1;
    } else if (scan.riskLevel === 'Medium Risk') {
      mediumCount += 1;
    } else if (scan.riskLevel === 'Low Risk') {
      lowCount += 1;
    } else {
      unableCount += 1;
    }
  }

  return {
    totalScans: scans.length,
    highOrCriticalCount,
    mediumCount,
    lowCount,
    unableCount,
    byContentType,
    lastScanAt: scans.length > 0 ? scans[0].createdAt : null,
  };
}

export function getSettings(): UserSettings {
  return readStoreSync().settings;
}

export async function updateSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const store = readStoreSync();
  const next: UserSettings = {
    displayName:
      typeof partial.displayName === 'string' && partial.displayName.trim().length > 0
        ? partial.displayName.trim().slice(0, 48)
        : store.settings.displayName,
    assistantLanguage:
      partial.assistantLanguage === 'hi' || partial.assistantLanguage === 'en'
        ? partial.assistantLanguage
        : store.settings.assistantLanguage,
    preferredEngine:
      partial.preferredEngine === 'auto' ||
      partial.preferredEngine === 'gemini' ||
      partial.preferredEngine === 'adaption'
        ? partial.preferredEngine
        : store.settings.preferredEngine,
  };
  store.settings = next;
  await enqueueWrite(store);
  return next;
}
