import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Trash2, X } from 'lucide-react';
import type { ProvidersMap } from '../lib/api';

interface KeyModalProps {
  isOpen: boolean;
  providers: ProvidersMap;
  currentProvider: string;
  currentModel: string;
  hasKey: boolean;
  onClose: () => void;
  onSave: (provider: string, model: string, apiKey: string) => Promise<void>;
  onClear: () => void;
}

export function KeyModal({
  isOpen,
  providers,
  currentProvider,
  currentModel,
  hasKey,
  onClose,
  onSave,
  onClear,
}: KeyModalProps) {
  const providerKeys = Object.keys(providers);
  const [provider, setProvider] = useState(currentProvider || 'gemini');
  const [model, setModel] = useState(currentModel || '');
  const [customModel, setCustomModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const p = providers[currentProvider] ? currentProvider : providerKeys[0] || 'gemini';
    setProvider(p);
    const cfg = providers[p];
    if (cfg) {
      if (currentModel && cfg.models.includes(currentModel)) {
        setModel(currentModel);
        setCustomModel('');
      } else if (currentModel) {
        setModel('__custom__');
        setCustomModel(currentModel);
      } else {
        setModel(cfg.default_model);
        setCustomModel('');
      }
    }
    setApiKey('');
    setError('');
  }, [isOpen, currentProvider, currentModel, providers]);

  if (!isOpen) return null;

  const activeConfig = providers[provider];
  const models = activeConfig?.models || [];

  const handleProviderChange = (next: string) => {
    setProvider(next);
    const cfg = providers[next];
    setModel(cfg?.default_model || '');
    setCustomModel('');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenModel = model === '__custom__' ? customModel.trim() : model.trim();
    if (!chosenModel) {
      setError('Please select or enter a model ID.');
      return;
    }
    if (!apiKey.trim()) {
      setError('Please enter your API key.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(provider, chosenModel, apiKey.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save encrypted key.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl border-2 border-[#181715] bg-[#FAF7F2] shadow-[8px_8px_0_#181715]">
        <div className="flex items-center justify-between border-b border-[#D8D1C4] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F26419] text-white">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-mono text-sm font-semibold text-[#181715]">
                Connect BYOK API Key
              </h2>
              <p className="text-xs text-[#6B6559]">
                Encrypted client-side &amp; wiped when tab closes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B6559] hover:bg-[#EAE4D7] hover:text-[#181715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block font-mono text-xs font-medium uppercase tracking-wider text-[#6B6559]">
              Provider
            </label>
            <div className="grid grid-cols-3 gap-2">
              {providerKeys.map((key) => {
                const selected = key === provider;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleProviderChange(key)}
                    className={`rounded-lg border px-2.5 py-2 text-left font-mono text-xs transition ${
                      selected
                        ? 'border-[#181715] bg-[#181715] font-semibold text-white'
                        : 'border-[#D8D1C4] bg-[#F4F0E8] text-[#181715] hover:border-[#181715]'
                    }`}
                  >
                    {providers[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-xs font-medium uppercase tracking-wider text-[#6B6559]">
              Model
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-lg border border-[#D8D1C4] bg-white px-3 py-2 font-mono text-xs text-[#181715] focus:border-[#181715] focus:outline-none"
            >
              {models.map((m) => (
                <option key={m} value={m}>
                  {m} {m === activeConfig?.default_model ? '(default)' : ''}
                </option>
              ))}
              {activeConfig?.allow_custom_model && (
                <option value="__custom__">Custom model ID...</option>
              )}
            </select>

            {model === '__custom__' && (
              <input
                type="text"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                placeholder="e.g. deepseek/deepseek-chat-v3-0324:free"
                className="mt-2 w-full rounded-lg border border-[#D8D1C4] bg-white px-3 py-2 font-mono text-xs text-[#181715] placeholder:text-[#9E9789] focus:border-[#181715] focus:outline-none"
              />
            )}
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-xs font-medium uppercase tracking-wider text-[#6B6559]">
              API Key
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={hasKey ? 'Enter new key to replace current session key' : 'Paste your provider API key'}
                autoComplete="off"
                className="w-full rounded-lg border border-[#D8D1C4] bg-white py-2 pl-3 pr-10 font-mono text-xs text-[#181715] placeholder:text-[#9E9789] focus:border-[#181715] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B6559] hover:text-[#181715]"
                aria-label="Toggle API key visibility"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[#DFD8CA] bg-[#F4F0E8] px-3 py-2.5 text-[11px] leading-relaxed text-[#5D574C]">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22A06B]" />
            <span>
              Your key is encrypted with Web Crypto <strong>AES-GCM</strong> in this browser tab&apos;s{' '}
              <code className="rounded bg-[#E7E0D3] px-1">sessionStorage</code>. Search &amp; embeddings run on
              our server; your key is never stored on disk or logged.
            </span>
          </div>

          {error && (
            <p className="rounded-lg border border-[#E7B4AD] bg-[#FFF1EF] px-3 py-2 font-mono text-xs text-[#912416]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            {hasKey ? (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2B4AD] bg-[#FFF3F1] px-3 py-2 font-mono text-xs font-medium text-[#A8291B] hover:bg-[#FFE5E1]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Wipe Session Key
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#D8D1C4] px-3.5 py-2 font-mono text-xs text-[#5D574C] hover:bg-[#EFEAE0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg border border-[#181715] bg-[#F26419] px-4 py-2 font-mono text-xs font-semibold text-white shadow-[2px_2px_0_#181715] hover:bg-[#DF560E] disabled:opacity-60"
              >
                {saving ? 'Encrypting...' : 'Save & Encrypt'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
