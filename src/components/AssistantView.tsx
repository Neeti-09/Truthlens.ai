import { useState } from 'react';
import { AlertTriangle, Bot, Languages, Loader2, Send, ShieldCheck } from 'lucide-react';
import { sendAssistantMessage } from '../lib/api';
import { CONTENT_TYPE_META } from '../lib/riskHelpers';
import type { AssistantMessage, ConfigStatus, ScanRecord } from '../types/scan';

interface AssistantViewProps {
  scans: ScanRecord[];
  activeScan: ScanRecord | null;
  defaultLanguage: 'en' | 'hi';
  configStatus: ConfigStatus | null;
}

const STARTER_PROMPTS = [
  'Why is this suspicious?',
  'Which exact signs did you find?',
  'Is this link safe to open?',
  'What should I do now?',
  'How can I report this?',
  'Explain this in simple Hindi.',
];

export function AssistantView({
  scans,
  activeScan,
  defaultLanguage,
  configStatus,
}: AssistantViewProps) {
  const [selectedScanId, setSelectedScanId] = useState<string>(activeScan?.id || '');
  const [language, setLanguage] = useState<'en' | 'hi'>(defaultLanguage);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [streamingReply, setStreamingReply] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedScan = scans.find((s) => s.id === selectedScanId) || null;

  const handleSend = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? input).trim();
    if (!text || isSending) return;

    setErrorMsg(null);
    const targetLang: 'en' | 'hi' = /hindi|हिंदी/i.test(text) ? 'hi' : language;
    if (targetLang !== language) {
      setLanguage(targetLang);
    }

    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overridePrompt) setInput('');
    setStreamingReply('');
    setIsSending(true);

    try {
      const res = await sendAssistantMessage({
        message: text,
        language: targetLang,
        scanId: selectedScanId || undefined,
        history: messages,
        onToken: (partial) => setStreamingReply(partial),
      });

      const assistantMsg: AssistantMessage = {
        id: `ast-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        createdAt: new Date().toISOString(),
      };
      setMessages([...nextHistory, assistantMsg]);
      setStreamingReply('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Assistant request failed.');
      setStreamingReply('');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#383838] pb-5">
        <div>
          <p className="text-sm font-medium text-[#A78BFA] mb-1">Interactive Co-Pilot</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F0E8]">
            TruthLens AI Assistant
          </h1>
          <p className="text-sm text-[#AAA9A6] mt-1">
            Ask follow-up questions grounded strictly in your scan evidence and safe next steps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Language Switch */}
          <div className="flex items-center gap-1 rounded-xl border border-[#383838] bg-[#181818] p-1">
            <Languages className="h-4 w-4 text-[#AAA9A6] ml-2 mr-1" />
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                language === 'en'
                  ? 'bg-[#FF762E] text-[#101010]'
                  : 'text-[#AAA9A6] hover:text-[#F4F0E8]'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                language === 'hi'
                  ? 'bg-[#FFD447] text-[#101010]'
                  : 'text-[#AAA9A6] hover:text-[#F4F0E8]'
              }`}
            >
              हिंदी (Hindi)
            </button>
          </div>
        </div>
      </div>

      {configStatus && !configStatus.anyAiConfigured && (
        <div className="rounded-xl border border-[#FF525C]/50 bg-[#FF525C]/10 p-4 flex items-start gap-3 text-sm">
          <AlertTriangle className="h-5 w-5 text-[#FF525C] shrink-0 mt-0.5" />
          <span>
            AI engine is not configured on the server. Add `GEMINI_API_KEY` or `ADAPTION_API_KEY`
            in Settings &gt; Secrets to chat with TruthLens AI Assistant.
          </span>
        </div>
      )}

      {/* Scan Context Selector */}
      <div className="rounded-2xl border border-[#383838] bg-[#202020] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <label htmlFor="assistant-scan-select" className="block text-xs font-medium text-[#AAA9A6]">
            Active Scan Context
          </label>
          <p className="text-xs text-[#F4F0E8] mt-0.5">
            {selectedScan
              ? `${CONTENT_TYPE_META[selectedScan.contentType]?.shortLabel} · ${selectedScan.riskLevel}`
              : 'General Digital Safety Mode (no specific scan attached)'}
          </p>
        </div>
        <select
          id="assistant-scan-select"
          value={selectedScanId}
          onChange={(e) => setSelectedScanId(e.target.value)}
          className="sm:max-w-xs w-full rounded-xl border border-[#383838] bg-[#141414] px-3.5 py-2 text-xs text-[#F4F0E8] focus:border-[#FF762E] focus:outline-none"
        >
          <option value="">General Safety Mode (No Scan)</option>
          {scans.map((s) => (
            <option key={s.id} value={s.id}>
              [{s.riskLevel}] {s.inputPreview.slice(0, 48)}
            </option>
          ))}
        </select>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isSending}
            onClick={() => handleSend(q)}
            className="rounded-xl border border-[#383838] bg-[#181818] px-3.5 py-2 text-xs font-medium text-[#F4F0E8] hover:border-[#FF762E]/70 hover:text-[#FFD447] transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Viewport */}
      <div className="rounded-2xl border border-[#383838] bg-[#181818] flex flex-col min-h-[400px] max-h-[560px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#383838] bg-[#202020] mb-3">
                <Bot className="h-6 w-6 text-[#FFD447]" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[#F4F0E8]">
                Ask anything about your scan or digital safety
              </h2>
              <p className="text-xs text-[#AAA9A6] max-w-md mt-1 leading-relaxed">
                TruthLens AI Assistant only cites evidence present in your scan report and will
                never invent external checks it did not perform.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#FF762E]/20 border border-[#FF762E]/40 text-[#F4F0E8]'
                      : 'bg-[#202020] border border-[#383838] text-[#F4F0E8]'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#FFD447] mb-1">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>TruthLens AI Assistant</span>
                    </div>
                  )}
                  {m.content}
                </div>
              </div>
            ))
          )}

          {isSending && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl border border-[#383838] bg-[#202020] px-4 py-3 text-sm leading-relaxed text-[#F4F0E8] whitespace-pre-wrap">
                <div className="flex items-center gap-2 text-xs text-[#AAA9A6] mb-1">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF9A4D]" />
                  <span>{streamingReply ? 'TruthLens AI Assistant' : 'Reviewing scan evidence...'}</span>
                </div>
                {streamingReply || null}
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mx-5 mb-3 rounded-xl border border-[#FF525C]/50 bg-[#FF525C]/10 px-4 py-2.5 text-xs text-[#FF525C]">
            {errorMsg}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-[#383838] p-4 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'इस स्कैन या सुरक्षा के बारे में हिंदी में पूछें...'
                : 'Ask a follow-up question about this scan...'
            }
            className="flex-1 rounded-xl border border-[#383838] bg-[#141414] px-4 py-2.5 text-sm text-[#F4F0E8] placeholder:text-[#AAA9A6]/50 focus:border-[#FF762E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            className="neon-gradient-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
