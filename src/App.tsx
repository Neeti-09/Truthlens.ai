import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AssistantView } from './components/AssistantView';
import { DashboardView } from './components/DashboardView';
import { HowItWorksView } from './components/HowItWorksView';
import { LandingPage, type AppPage } from './components/LandingPage';
import { ScanHistoryView } from './components/ScanHistoryView';
import { ScanResultsView } from './components/ScanResultsView';
import { SettingsView } from './components/SettingsView';
import { UniversalScannerView } from './components/UniversalScannerView';
import {
  clearScans,
  deleteScan,
  fetchConfigStatus,
  fetchScans,
  fetchSettings,
  saveSettings,
} from './lib/api';
import type {
  ConfigStatus,
  ScanContentType,
  ScanRecord,
  ScanStats,
  UserSettings,
} from './types/scan';

const EMPTY_STATS: ScanStats = {
  totalScans: 0,
  highOrCriticalCount: 0,
  mediumCount: 0,
  lowCount: 0,
  unableCount: 0,
  byContentType: {
    message: 0,
    email: 0,
    url: 0,
    qr: 0,
    payment_image: 0,
    document: 0,
  },
  lastScanAt: null,
};

const DEFAULT_SETTINGS: UserSettings = {
  displayName: 'Safety Operator',
  assistantLanguage: 'en',
  preferredEngine: 'auto',
};

export default function App() {
  const [page, setPage] = useState<AppPage>('landing');
  const [scannerMode, setScannerMode] = useState<ScanContentType>('message');
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [stats, setStats] = useState<ScanStats>(EMPTY_STATS);
  const [activeScan, setActiveScan] = useState<ScanRecord | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [configStatus, setConfigStatus] = useState<ConfigStatus | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [scansRes, settingsRes, cfgRes] = await Promise.all([
        fetchScans(),
        fetchSettings(),
        fetchConfigStatus(),
      ]);
      setScans(scansRes.scans);
      setStats(scansRes.stats);
      setSettings(settingsRes);
      setConfigStatus(cfgRes);
      setActiveScan((prev) => prev || (scansRes.scans.length > 0 ? scansRes.scans[0] : null));
    } catch (err) {
      console.error('Failed to load workspace state:', err);
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const handleNavigate = (nextPage: AppPage, presetMode?: ScanContentType) => {
    if (presetMode) {
      setScannerMode(presetMode);
    }
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleScanComplete = (record: ScanRecord) => {
    setActiveScan(record);
    setPage('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const nextScans = [record, ...scans.filter((s) => s.id !== record.id)].slice(0, 200);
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
    for (const s of nextScans) {
      if (s.contentType in byContentType) byContentType[s.contentType] += 1;
      if (s.riskLevel === 'High Risk' || s.riskLevel === 'Critical Risk') {
        highOrCriticalCount += 1;
      } else if (s.riskLevel === 'Medium Risk') {
        mediumCount += 1;
      } else if (s.riskLevel === 'Low Risk') {
        lowCount += 1;
      } else {
        unableCount += 1;
      }
    }
    setScans(nextScans);
    setStats({
      totalScans: nextScans.length,
      highOrCriticalCount,
      mediumCount,
      lowCount,
      unableCount,
      byContentType,
      lastScanAt: nextScans[0]?.createdAt ?? null,
    });
  };

  const handleOpenReport = (scan: ScanRecord) => {
    setActiveScan(scan);
    setPage('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteScan = async (id: string) => {
    const res = await deleteScan(id);
    setScans((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeScan?.id === id) {
        setActiveScan(next[0] || null);
      }
      return next;
    });
    setStats(res.stats);
  };

  const handleClearAll = async () => {
    const res = await clearScans();
    setScans([]);
    setStats(res.stats);
    setActiveScan(null);
  };

  const handleSaveSettings = async (partial: Partial<UserSettings>) => {
    const updated = await saveSettings(partial);
    setSettings(updated);
  };

  if (page === 'landing') {
    return <LandingPage onNavigate={handleNavigate} totalScans={stats.totalScans} />;
  }

  return (
    <AppShell
      activePage={page}
      hasActiveScan={Boolean(activeScan)}
      scanCount={stats.totalScans}
      onNavigate={(p) => handleNavigate(p)}
    >
      {page === 'dashboard' && (
        <DashboardView
          settings={settings}
          stats={stats}
          scans={scans}
          configStatus={configStatus}
          onNavigate={handleNavigate}
          onOpenReport={handleOpenReport}
        />
      )}

      {page === 'scanner' && (
        <UniversalScannerView
          key={scannerMode}
          initialMode={scannerMode}
          configStatus={configStatus}
          onScanComplete={handleScanComplete}
        />
      )}

      {page === 'results' && activeScan && (
        <ScanResultsView
          scan={activeScan}
          onScanAgain={() => handleNavigate('scanner', activeScan.contentType)}
          onAskAssistant={(scan) => {
            setActiveScan(scan);
            handleNavigate('assistant');
          }}
        />
      )}

      {page === 'results' && !activeScan && (
        <UniversalScannerView
          initialMode={scannerMode}
          configStatus={configStatus}
          onScanComplete={handleScanComplete}
        />
      )}

      {page === 'history' && (
        <ScanHistoryView
          scans={scans}
          onOpenReport={handleOpenReport}
          onDeleteScan={handleDeleteScan}
          onClearAll={handleClearAll}
          onStartNewScan={() => handleNavigate('scanner')}
        />
      )}

      {page === 'assistant' && (
        <AssistantView
          scans={scans}
          activeScan={activeScan}
          defaultLanguage={settings.assistantLanguage}
          configStatus={configStatus}
        />
      )}

      {page === 'how-it-works' && (
        <HowItWorksView onOpenScanner={() => handleNavigate('scanner')} />
      )}

      {page === 'settings' && (
        <SettingsView
          settings={settings}
          configStatus={configStatus}
          scanCount={stats.totalScans}
          onSaveSettings={handleSaveSettings}
          onClearHistory={handleClearAll}
        />
      )}
    </AppShell>
  );
}
