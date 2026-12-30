import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Bot,
  Compass,
  Cpu,
  KeyRound,
  Layers,
  Loader2,
  PanelRight,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DetailsPanel } from './components/DetailsPanel';
import { KeyModal } from './components/KeyModal';
import { MessageBubble, type UiMessage } from './components/MessageBubble';
import { WakeBanner } from './components/WakeBanner';
import {
  checkHealth,
  fetchOrgDetails,
  fetchProviders,
  sendChat,
  type OrgCardData,
  type ProvidersMap,
  type SessionState,
} from './lib/api';
import {
  clearSessionKey,
  loadEncryptedSession,
  loadSavedMeta,
  saveEncryptedSession,
} from './lib/crypto';

const FALLBACK_PROVIDERS: ProvidersMap = {
  gemini: {
    label: 'Google Gemini',
    default_model: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    allow_custom_model: true,
  },
  groq: {
    label: 'Groq',
    default_model: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'qwen/qwen3-32b'],
    allow_custom_model: true,
  },
  openrouter: {
    label: 'OpenRouter',
    default_model: 'openai/gpt-4o-mini',
    models: [
      'openai/gpt-4o-mini',
      'google/gemini-2.5-flash',
      'anthropic/claude-sonnet-4',
      'meta-llama/llama-3.3-70b-instruct:free',
    ],
    allow_custom_model: true,
  },
  anthropic: {
    label: 'Anthropic',
    default_model: 'claude-sonnet-4-20250514',
    models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'],
    allow_custom_model: true,
  },
  openai: {
    label: 'OpenAI',
    default_model: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    allow_custom_model: true,
  },
  grok: {
    label: 'Grok (xAI)',
    default_model: 'grok-3-mini',
    models: ['grok-3-mini', 'grok-3'],
    allow_custom_model: true,
  },
};

const QUICK_PROMPTS = [
  {
    label: 'ML & AI Orgs',
    prompt: 'Which organizations are accepting contributions in ML?',
  },
  {
    label: 'GSoC 2026 Orgs',
    prompt: 'Which organizations took part in GSoC 2026?',
  },
  {
    label: 'Python + Systems',
    prompt: 'Show me consistent Python organizations in GSoC',
  },
  {
    label: 'Top 5 Follow-up',
    prompt: 'Top 5 pls',
  },
];

const INITIAL_SESSION: SessionState = {
  candidate_org_ids: [],
  selected_org_id: null,
};

export function App() {
  const [providers, setProviders] = useState<ProvidersMap>(FALLBACK_PROVIDERS);
  const [provider, setProvider] = useState('gemini');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [apiKey, setApiKey] = useState('');
  const [keyModalOpen, setKeyModalOpen] = useState(false);

  const [backendStatus, setBackendStatus] = useState<'checking' | 'waking' | 'ready' | 'error'>(
    'checking'
  );

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [sessionState, setSessionState] = useState<SessionState>(INITIAL_SESSION);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const [candidateCards, setCandidateCards] = useState<OrgCardData[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<OrgCardData | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(false);
  const [showDetailsMobile, setShowDetailsMobile] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const wakeAndLoadBackend = useCallback(async () => {
    setBackendStatus('checking');
    const wakeTimer = window.setTimeout(() => {
      setBackendStatus((prev) => (prev === 'checking' ? 'waking' : prev));
    }, 1800);

    try {
      const ok = await checkHealth();
      window.clearTimeout(wakeTimer);
      if (!ok) {
        setBackendStatus('error');
        return;
      }
      setBackendStatus('ready');
      const map = await fetchProviders();
      if (map && Object.keys(map).length > 0) {
        setProviders(map);
      }
    } catch {
      window.clearTimeout(wakeTimer);
      setBackendStatus('error');
    }
  }, []);

  useEffect(() => {
    wakeAndLoadBackend();

    const meta = loadSavedMeta();
    if (meta) {
      setProvider(meta.provider);
      setModel(meta.model);
    }
    loadEncryptedSession().then((saved) => {
      if (saved) {
        setProvider(saved.provider);
        setModel(saved.model);
        setApiKey(saved.apiKey);
      }
    });
  }, [wakeAndLoadBackend]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSaveKey = async (nextProvider: string, nextModel: string, nextKey: string) => {
    await saveEncryptedSession({
      provider: nextProvider,
      model: nextModel,
      apiKey: nextKey,
    });
    setProvider(nextProvider);
    setModel(nextModel);
    setApiKey(nextKey);
    setChatError('');
  };

  const handleClearKey = () => {
    clearSessionKey();
    setApiKey('');
  };

  const handleSelectOrg = async (org: OrgCardData) => {
    setSelectedOrg(org);
    setShowDetailsMobile(true);
    if (org.years && org.recent_projects && org.repositories) return;

    setLoadingOrg(true);
    try {
      const full = await fetchOrgDetails(org.id);
      setSelectedOrg(full);
    } catch {
      // keep summary card data if full lookup fails
    } finally {
      setLoadingOrg(false);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    if (!apiKey) {
      setKeyModalOpen(true);
      return;
    }

    const userMsg: UiMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!overrideText) setInput('');
    setChatError('');
    setSending(true);

    const startedAt = performance.now();
    try {
      const res = await sendChat({
        provider,
        model,
        api_key: apiKey,
        messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        session_state: sessionState,
      });

      const elapsedSec = (performance.now() - startedAt) / 1000;
      const botMsg: UiMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: res.reply,
        cards: res.cards,
        elapsedSec,
      };

      setMessages((prev) => [...prev, botMsg]);
      setSessionState(res.session_state);

      if (res.cards && res.cards.length > 0) {
        if (res.cards.length === 1 && res.cards[0].recent_projects) {
          setSelectedOrg(res.cards[0]);
        } else {
          setCandidateCards(res.cards);
        }
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleResetChat = () => {
    setMessages([]);
    setSessionState(INITIAL_SESSION);
    setCandidateCards([]);
    setSelectedOrg(null);
    setChatError('');
  };

  const providerLabel = providers[provider]?.label || provider;

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#DDD7CA]">
      <div className="flex h-full w-full overflow-hidden border-2 border-[#181715] bg-[#FAF7F2]">
        {/* LEFT DARK SIDEBAR */}
        <aside className="hidden w-72 shrink-0 flex-col justify-between bg-[#181715] p-5 text-[#EDE8DE] md:flex">
          <div className="space-y-6">
            {/* Brand */}
            <div className="flex items-center justify-between border-b border-[#2E2C28] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F26419] font-mono text-xs font-bold text-white">
                  GS
                </div>
                <div>
                  <h1 className="font-mono text-xs font-bold tracking-wider text-white">
                    GSOC SPACE
                  </h1>
                  <p className="font-mono text-[10px] text-[#9A9387]">2016–2026 Archive</p>
                </div>
              </div>
            </div>

            {/* Quick Discovery Shortcuts */}
            <div className="space-y-2">
              <p className="px-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#7E786E]">
                Quick Queries
              </p>
              <div className="space-y-1">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleSend(item.prompt)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left font-mono text-xs text-[#C7C0B4] transition hover:bg-[#252320] hover:text-white"
                  >
                    <Compass className="h-3.5 w-3.5 shrink-0 text-[#F26419]" />
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Context Indicator */}
            <div className="space-y-2">
              <p className="px-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#7E786E]">
                Active Context
              </p>
              <div className="rounded-xl border border-[#2C2A26] bg-[#201E1B] p-3 font-mono text-[11px]">
                <div className="flex items-center justify-between text-[#B7B0A3]">
                  <span>Candidates</span>
                  <span className="font-semibold text-white">
                    {sessionState.candidate_org_ids.length}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[#B7B0A3]">
                  <span>Ranking</span>
                  <span className="text-[#F26419]">Consistency</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom BYOK Status Card */}
          <div className="space-y-2.5 rounded-xl border border-[#2E2C28] bg-[#201E1B] p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-white">
                <span
                  className={`h-2 w-2 rounded-full ${
                    apiKey ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
                  }`}
                />
                {apiKey ? providerLabel : 'No API Key'}
              </span>
              <ShieldCheck className="h-3.5 w-3.5 text-[#22C55E]" />
            </div>

            <p className="truncate font-mono text-[10px] text-[#9A9387]">
              {apiKey ? `${model} · AES-GCM` : 'Connect BYOK key to chat'}
            </p>

            <div className="flex gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setKeyModalOpen(true)}
                className="flex-1 rounded-lg bg-[#2D2B27] px-2.5 py-1.5 font-mono text-[11px] font-medium text-white hover:bg-[#3A3732]"
              >
                {apiKey ? 'Switch Key' : 'Connect Key'}
              </button>
              {apiKey && (
                <button
                  type="button"
                  onClick={handleClearKey}
                  title="Wipe session key"
                  className="rounded-lg bg-[#33221F] px-2 py-1.5 text-[#F87171] hover:bg-[#452B26]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* CENTER CHAT CANVAS */}
        <main className="dot-grid flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="flex items-center justify-between border-b border-[#D8D1C4] bg-[#FAF7F2]/95 px-4 py-3 backdrop-blur-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[#181715] bg-white md:hidden">
                <Bot className="h-4 w-4 text-[#F26419]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-mono text-sm font-semibold text-[#181715]">
                    GSoC Org Discovery
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] ${
                      backendStatus === 'ready'
                        ? 'bg-[#E6F6EE] text-[#157347]'
                        : 'bg-[#FFF3DC] text-[#8C5A08]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        backendStatus === 'ready' ? 'bg-[#22A06B]' : 'bg-[#D97706]'
                      }`}
                    />
                    {backendStatus === 'ready'
                      ? 'Online'
                      : backendStatus === 'error'
                        ? 'Offline'
                        : 'Waking...'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetChat}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D1C4] bg-white px-2.5 py-1.5 font-mono text-xs text-[#4A463E] hover:border-[#181715] hover:text-[#181715]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New Chat</span>
              </button>

              <button
                type="button"
                onClick={() => setKeyModalOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-medium ${
                  apiKey
                    ? 'border-[#181715] bg-[#181715] text-white'
                    : 'border-[#181715] bg-[#F26419] text-white shadow-[2px_2px_0_#181715]'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{apiKey ? providerLabel : 'Add API Key'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDetailsMobile((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D8D1C4] bg-white p-1.5 text-[#181715] lg:hidden"
                aria-label="Toggle organization details panel"
              >
                <PanelRight className="h-4 w-4" />
              </button>
            </div>
          </header>

          <WakeBanner status={backendStatus} onRetry={wakeAndLoadBackend} />

          {/* Messages Feed */}
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6 custom-scrollbar">
            {messages.length === 0 ? (
              <div className="mx-auto mt-8 max-w-xl space-y-6">
                <div className="rounded-2xl border-2 border-[#181715] bg-white p-6 shadow-[5px_5px_0_#181715]">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD2] bg-[#FAF7F2] px-2.5 py-1 font-mono text-[11px] text-[#5D574C]">
                    <Sparkles className="h-3 w-3 text-[#F26419]" />
                    519 Orgs · 12,095 Accepted Projects (2016–2026)
                  </div>
                  <h3 className="mt-3 font-mono text-lg font-bold text-[#181715]">
                    Find your ideal Google Summer of Code organization.
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5D574C]">
                    Search by domain or tech stack, rank organizations by multi-year GSoC consistency,
                    and inspect accepted projects and repository links—powered by your own encrypted
                    API key.
                  </p>

                  {!apiKey && (
                    <button
                      type="button"
                      onClick={() => setKeyModalOpen(true)}
                      className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#181715] bg-[#F26419] px-4 py-2 font-mono text-xs font-semibold text-white shadow-[3px_3px_0_#181715] hover:bg-[#DF560E]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Connect API Key to Start
                    </button>
                  )}
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {QUICK_PROMPTS.slice(0, 3).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleSend(item.prompt)}
                      className="rounded-xl border border-[#D8D1C4] bg-[#FAF7F2] p-3.5 text-left transition hover:border-[#181715] hover:bg-white"
                    >
                      <p className="font-mono text-xs font-semibold text-[#181715]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-xs text-[#6B6559]">{item.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  selectedOrgId={selectedOrg?.id ?? null}
                  onSelectOrg={handleSelectOrg}
                />
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 font-mono text-xs text-[#6B6559]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F26419]" />
                Searching GSoC archive &amp; thinking...
              </div>
            )}

            {chatError && (
              <div className="rounded-xl border border-[#E7B4AD] bg-[#FFF1EF] px-4 py-3 font-mono text-xs text-[#912416]">
                {chatError}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Bottom Composer (Dribbble Pill Bar + Orange Send Box) */}
          <div className="border-t border-[#D8D1C4] bg-[#FAF7F2]/95 px-4 pb-4 pt-3 sm:px-6">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D1C4] bg-[#F4F0E8] px-2.5 py-1 font-mono text-[11px] font-medium text-[#181715]">
                <Layers className="h-3 w-3 text-[#F26419]" />
                Consistency Rank
              </span>

              <button
                type="button"
                onClick={() => setKeyModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D1C4] bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-[#181715] hover:border-[#181715]"
              >
                <Cpu className="h-3 w-3 text-[#22A06B]" />
                <span>
                  {providerLabel} · {model}
                </span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-end gap-2 rounded-2xl border-2 border-[#181715] bg-white p-2 shadow-[4px_4px_0_#181715]"
            >
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  apiKey
                    ? 'Ask about ML orgs, "top 5 pls", or "details of NumFOCUS"...'
                    : 'Connect your API key first to start chatting...'
                }
                className="max-h-32 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[#181715] placeholder:text-[#9E9789] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#181715] bg-[#F26419] text-white transition hover:bg-[#DF560E] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>
          </div>
        </main>

        {/* RIGHT INSPECTOR PANEL (DESKTOP) */}
        <aside className="hidden w-96 shrink-0 border-l border-[#D8D1C4] bg-[#F4F0E8] lg:block xl:w-[420px]">
          <DetailsPanel
            org={selectedOrg}
            candidates={candidateCards}
            loading={loadingOrg}
            onSelectOrg={handleSelectOrg}
            onAskAboutOrg={(name) => handleSend(`Give me full details of ${name}`)}
          />
        </aside>

        {/* RIGHT INSPECTOR DRAWER (MOBILE/TABLET) */}
        {showDetailsMobile && (
          <div className="fixed inset-0 z-40 flex justify-end bg-black/40 lg:hidden">
            <div className="h-full w-full max-w-sm border-l-2 border-[#181715] bg-[#F4F0E8]">
              <div className="flex justify-end border-b border-[#D8D1C4] px-3 py-2">
                <button
                  type="button"
                  onClick={() => setShowDetailsMobile(false)}
                  className="rounded px-2 py-1 font-mono text-xs text-[#181715] hover:bg-[#E7E0D3]"
                >
                  Close ✕
                </button>
              </div>
              <div className="h-[calc(100%-41px)]">
                <DetailsPanel
                  org={selectedOrg}
                  candidates={candidateCards}
                  loading={loadingOrg}
                  onSelectOrg={handleSelectOrg}
                  onAskAboutOrg={(name) => {
                    setShowDetailsMobile(false);
                    handleSend(`Give me full details of ${name}`);
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <KeyModal
        isOpen={keyModalOpen}
        providers={providers}
        currentProvider={provider}
        currentModel={model}
        hasKey={Boolean(apiKey)}
        onClose={() => setKeyModalOpen(false)}
        onSave={handleSaveKey}
        onClear={handleClearKey}
      />
    </div>
  );
}

export default App;
