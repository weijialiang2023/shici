import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';
import type { ApiProviderPresetId, RoleplayApiConfig } from '../types/roleplay';
import { API_PROVIDER_PRESETS, getProviderPreset, isApiConfigReady } from '../lib/roleplayConfig';
import { testApiConnection, type ApiTestResult } from '../lib/roleplayAi';

interface RoleplayApiModalProps {
  open: boolean;
  config: RoleplayApiConfig;
  onClose: () => void;
  onSave: (next: RoleplayApiConfig) => void;
}

export function RoleplayApiModal({ open, config, onClose, onSave }: RoleplayApiModalProps) {
  const [draft, setDraft] = useState<RoleplayApiConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ApiTestResult | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setTestResult(null);
      setShowAdvanced(config.providerId === 'custom');
    }
  }, [config, open]);

  if (!open) return null;

  const activePreset = getProviderPreset(draft.providerId);

  function selectProvider(id: ApiProviderPresetId) {
    const preset = getProviderPreset(id);
    setTestResult(null);
    if (id === 'custom') setShowAdvanced(true);
    setDraft((prev) => ({
      ...prev,
      providerId: id,
      baseUrl: id === 'custom' ? prev.baseUrl : preset.baseUrl,
      model: id === 'custom' ? prev.model : preset.defaultModel
    }));
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await testApiConnection(draft));
    } finally {
      setTesting(false);
    }
  }

  const ready = isApiConfigReady(draft);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="配置口语对话 API"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--ink)]">配置口语 AI 接口</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--ok)]" aria-hidden="true" />
          密钥仅存在本地浏览器，直连所选模型接口。
        </p>

        {/* Provider Presets */}
        <div className="mt-4">
          <div className="text-xs font-medium text-[var(--muted)]">选择服务商</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {API_PROVIDER_PRESETS.map((preset) => {
              const active = draft.providerId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectProvider(preset.id)}
                  className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* API Key */}
        <div className="mt-4">
          <label htmlFor="rp-api-key" className="block text-xs font-medium text-[var(--muted)]">
            API Key
          </label>
          <div className="relative mt-1.5">
            <input
              id="rp-api-key"
              type={showKey ? 'text' : 'password'}
              value={draft.apiKey}
              onChange={(e) => setDraft((p) => ({ ...p, apiKey: e.target.value }))}
              placeholder={activePreset.keyPlaceholder}
              className="min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] py-2.5 pl-3.5 pr-11 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? '隐藏密钥' : '显示密钥'}
              className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)]"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Collapsible Advanced Settings */}
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
            {showAdvanced ? '收起高级设置' : '高级设置（接口地址 / 模型 / 自动朗读）'}
          </button>

          {showAdvanced && (
            <div className="mt-2.5 space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
              <div>
                <label htmlFor="rp-base-url" className="block text-xs font-medium text-[var(--muted)]">
                  Base URL
                </label>
                <input
                  id="rp-base-url"
                  type="url"
                  value={draft.baseUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, baseUrl: e.target.value }))}
                  placeholder="https://api.openai.com/v1"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label htmlFor="rp-model" className="block text-xs font-medium text-[var(--muted)]">
                  模型名称
                </label>
                <input
                  id="rp-model"
                  type="text"
                  value={draft.model}
                  onChange={(e) => setDraft((p) => ({ ...p, model: e.target.value }))}
                  placeholder="如 gemini-2.5-flash / deepseek-chat"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <label className="flex min-h-[36px] items-center justify-between text-xs text-[var(--ink-soft)]">
                <span>AI 回复后自动朗读</span>
                <input
                  type="checkbox"
                  checked={draft.autoSpeak}
                  onChange={(e) => setDraft((p) => ({ ...p, autoSpeak: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>
            </div>
          )}
        </div>

        {testResult && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              testResult.ok
                ? 'border-[var(--ok)]/35 bg-[var(--ok)]/10 text-[var(--ok)]'
                : 'border-[var(--warn)]/35 bg-[var(--warn)]/10 text-[var(--warn)]'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{testResult.message}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={!ready || testing}
            onClick={() => void handleTest()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-45"
          >
            {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {testing ? '测试中…' : '测试连接'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[var(--line)] px-4 py-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="min-h-[44px] rounded-xl bg-[var(--cta-bg)] px-5 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
            >
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
