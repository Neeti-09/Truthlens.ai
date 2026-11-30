import { useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  FileCheck2,
  History,
  LayoutDashboard,
  Menu,
  ScanSearch,
  Settings,
  X,
} from 'lucide-react';
import type { AppPage } from './LandingPage';
import { TruthLensLogo } from './TruthLensLogo';

interface AppShellProps {
  activePage: AppPage;
  hasActiveScan: boolean;
  scanCount: number;
  onNavigate: (page: AppPage) => void;
  children: ReactNode;
}

export function AppShell({
  activePage,
  hasActiveScan,
  scanCount,
  onNavigate,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{
    id: AppPage;
    label: string;
    icon: typeof LayoutDashboard;
    hidden?: boolean;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'scanner', label: 'Universal Scanner', icon: ScanSearch },
    { id: 'results', label: 'Scan Results', icon: FileCheck2, hidden: !hasActiveScan },
    { id: 'history', label: 'Scan History', icon: History, count: scanCount },
    { id: 'assistant', label: 'AI Safety Assistant', icon: Bot },
    { id: 'how-it-works', label: 'How It Works', icon: BookOpen },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleSelect = (page: AppPage) => {
    setMobileOpen(false);
    onNavigate(page);
  };

  return (
    <div className="min-h-screen bg-[#101010] text-[#F4F0E8] flex flex-col lg:flex-row">
      {/* Compact Mobile Header (< 15% viewport height) */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between border-b border-[#383838] bg-[#181818]/95 backdrop-blur-md px-4 py-3">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <TruthLensLogo size={30} />
          <span className="font-display text-base font-bold tracking-tight text-[#F4F0E8]">
            TruthLens AI
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelect('scanner')}
            className="neon-gradient-btn rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            New Scan
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#383838] bg-[#202020] text-[#F4F0E8] cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#181818] border-r border-[#383838] p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-[#383838]">
                <div className="flex items-center gap-2.5">
                  <TruthLensLogo size={30} />
                  <span className="font-display text-base font-bold">TruthLens AI</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-lg text-[#AAA9A6] hover:text-[#F4F0E8]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1.5">
                {navItems
                  .filter((item) => !item.hidden)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FF762E]/15 text-[#FFD447] border border-[#FF762E]/40'
                            : 'text-[#AAA9A6] hover:bg-[#202020] hover:text-[#F4F0E8] border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-3 whitespace-nowrap">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="font-mono-tabular text-xs text-[#AAA9A6]">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => handleSelect('landing')}
              className="flex items-center gap-2 text-xs text-[#AAA9A6] hover:text-[#F4F0E8] pt-4 border-t border-[#383838] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Overview</span>
            </button>
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-[#383838] bg-[#181818] p-5 sticky top-0 h-screen">
        <div>
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="flex items-center gap-3 mb-8 px-1 text-left cursor-pointer group"
          >
            <TruthLensLogo size={36} animated />
            <div>
              <p className="font-display text-base font-bold tracking-tight text-[#F4F0E8] group-hover:text-[#FFD447] transition-colors">
                TruthLens AI
              </p>
              <p className="text-[11px] text-[#AAA9A6]">See Beyond What You See</p>
            </div>
          </button>

          <nav className="space-y-1.5" aria-label="Workspace Navigation">
            {navItems
              .filter((item) => !item.hidden)
              .map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FF762E]/15 text-[#FFD447] border border-[#FF762E]/40'
                        : 'text-[#AAA9A6] hover:bg-[#202020] hover:text-[#F4F0E8] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3 whitespace-nowrap">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono-tabular text-xs text-[#AAA9A6]">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="border-t border-[#383838] pt-4 space-y-3">
          <button
            type="button"
            onClick={() => handleSelect('scanner')}
            className="neon-gradient-btn w-full rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            Launch Scanner
          </button>
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="w-full flex items-center justify-center gap-2 rounded-lg py-2 text-xs text-[#AAA9A6] hover:text-[#F4F0E8] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Landing Page</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 bg-[#101010] truthlens-grid-bg">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-8 py-6 sm:py-8">{children}</div>
      </main>
    </div>
  );
}
