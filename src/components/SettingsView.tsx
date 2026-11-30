import { useState } from 'react';
import { Check, Cpu, Save, Trash2 } from 'lucide-react';
import type { ConfigStatus, PreferredAiEngine, UserSettings } from '../types/scan';

interface SettingsViewProps {
  settings: UserSettings;
  configStatus: ConfigStatus | null;
  scanCount: number;
  onSaveSettings: (partial: Partial<UserSettings>) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

export function SettingsView({
  settings,
  configStatus,
  scanCount,
  onSaveSettings,
  onClearHistory,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [assistantLanguage, setAssistantLanguage] = useState<'en' | 'hi'>(
    settings.assistantLanguage,
  );
  const [preferredEngine, setPreferredEngine] = useState<PreferredAiEngine>(
    settings.preferredEngine,
  );
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        displayName: displayName.trim() || 'Safety Operator',
        assistantLanguage,
        preferredEngine,
      });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div className="border-b border-[#383838] pb-5">
        <p className="text-sm font-medium text-[#FF9A4D] mb-1">Workspace Preferences</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F0E8]">
          Settings
        </h1>
        <p className="text-sm text-[#AAA9A6] mt-1">
          Personalize your command center, assistant language, and server-side AI routing.
        </p>
      </div>

      {/* Preferences Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#383838] bg-[#202020] p-6 space-y-6"
      >
        <div className="space-y-2">
          <label htmlFor="settings-name" className="block text-xs font-medium text-[#AAA9A6]">
            Dashboard Display Name
          </label>
          <input
            id="settings-name"
            type="text"
            maxLength={48}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-xl border border-[#383838] bg-[#141414] px-4 py-2.5 text-sm text-[#F4F0E8] focus:border-[#FF762E] focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="settings-lang" className="block text-xs font-medium text-[#AAA9A6]">
            Default TruthLens AI Assistant Language
          </label>
          <select
            id="settings-lang"
            value={assistantLanguage}
            onChange={(e) => setAssistantLanguage(e.target.value === 'hi' ? 'hi' : 'en')}
            className="w-full rounded-xl border border-[#383838] bg-[#141414] px-4 py-2.5 text-sm text-[#F4F0E8] focus:border-[#FF762E] focus:outline-none"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिंदी)</option>
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="settings-engine" className="block text-xs font-medium text-[#AAA9A6]">
            Preferred AI Analysis Engine
          </label>
          <select
            id="settings-engine"
            value={preferredEngine}
            onChange={(e) => setPreferredEngine(e.target.value as PreferredAiEngine)}
            className="w-full rounded-xl border border-[#383838] bg-[#141414] px-4 py-2.5 text-sm text-[#F4F0E8] focus:border-[#FF762E] focus:outline-none"
          >
            <option value="auto">Auto (Adaption AI for text/URLs, Gemini for multimodal)</option>
            <option value="gemini">Gemini 4 Hydrogen</option>
            <option value="adaption">Adaption AI</option>
          </select>
        </div>

        <div className="pt-2 flex items-center justify-between gap-4">
          <div className="text-xs text-[#63DDA0] flex items-center gap-1.5">
            {savedToast && (
              <>
                <Check className="h-4 w-4" />
                <span>Preferences saved</span>
              </>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="neon-gradient-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* Server Provider Status (read-only, no key inputs) */}
      <div className="rounded-2xl border border-[#383838] bg-[#202020] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Cpu className="h-5 w-5 text-[#FFD447]" />
          <h2 className="font-display text-lg font-semibold text-[#F4F0E8]">
            Server-Side AI Engine Availability
          </h2>
        </div>
        <p className="text-xs text-[#AAA9A6]">
          API credentials are stored exclusively in server environment variables and never exposed
          to the browser.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl border border-[#383838] bg-[#181818] p-4">
            <p className="text-xs text-[#AAA9A6]">Gemini AI ({configStatus?.geminiModel || 'gemini-4-hydrogen'})</p>
            <p
              className={`text-sm font-semibold mt-1 ${
                configStatus?.geminiConfigured ? 'text-[#63DDA0]' : 'text-[#FF525C]'
              }`}
            >
              {configStatus?.geminiConfigured ? 'Configured on server' : 'Not configured'}
            </p>
          </div>
          <div className="rounded-xl border border-[#383838] bg-[#181818] p-4">
            <p className="text-xs text-[#AAA9A6]">
              Adaption AI ({configStatus?.adaptionModel || 'qwen3.5-397b'})
            </p>
            <p
              className={`text-sm font-semibold mt-1 ${
                configStatus?.adaptionConfigured ? 'text-[#63DDA0]' : 'text-[#AAA9A6]'
              }`}
            >
              {configStatus?.adaptionConfigured ? 'Configured on server' : 'Optional — Not set'}
            </p>
          </div>
        </div>
      </div>

      {/* Stored Scan History Management */}
      <div className="rounded-2xl border border-[#383838] bg-[#202020] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F4F0E8]">Stored Scan Data</h2>
          <p className="text-xs text-[#AAA9A6] mt-0.5 font-mono-tabular">
            {scanCount} saved report(s) stored in local server persistence
          </p>
        </div>

        {scanCount > 0 &&
          (!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#383838] bg-[#181818] px-4 py-2.5 text-xs font-semibold text-[#FF525C] hover:border-[#FF525C]/60 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete All History</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearHistory();
                  setConfirmClear(false);
                }}
                className="rounded-xl bg-[#FF525C] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-xl border border-[#383838] px-3 py-2 text-xs text-[#AAA9A6] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}
