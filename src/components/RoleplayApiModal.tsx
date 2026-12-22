import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X, AlertCircle } from 'lucide-react';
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
  const [showAdvancedAudio, setShowAdvancedAudio] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ApiTestResult | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setTestResult(null);
      setShowAdvancedAudio(Boolean(config.useApiStt || config.useApiTts));
    }
  }, [config, open]);

  if (!open) return null;

  const activePreset = getProviderPreset(draft.providerId);

  function selectProvider(id: ApiProviderPresetId) {
    const preset = getProviderPreset(id);
    setTestResult(null);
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
      const res = await testApiConnection(draft);
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  }

  function handleSave() {
    onSave(draft);
    onClose();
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
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--ink)]">配置你的 AI API</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--ok)]" aria-hidden="true" />
          API Key 仅保存在本机浏览器中，直连你填的接口，不会上传至任何第三方服务器。
        </p>

        {/* Provider Presets */}
        <div className="mt-5">
          <div className="text-xs font-medium text-[var(--muted)]">服务商快捷预设</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {API_PROVIDER_PRESETS.map((preset) => {
              const active = draft.providerId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectProvider(preset.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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

        {/* Base URL, API Key, Model */}
        <div className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="rp-base-url" className="block text-xs font-medium text-[var(--muted)]">
              接口地址（OpenAI 兼容 Base URL）
            </label>
            <input
              id="rp-base-url"
              type="url"
              value={draft.baseUrl}
              onChange={(e) => {
                setTestResult(null);
                setDraft((p) => ({ ...p, baseUrl: e.target.value }));
              }}
              placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label htmlFor="rp-api-key" className="block text-xs font-medium text-[var(--muted)]">
              API Key
            </label>
            <div className="relative mt-1.5">
              <input
                id="rp-api-key"
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => {
                  setTestResult(null);
                  setDraft((p) => ({ ...p, apiKey: e.target.value }));
                }}
                placeholder={activePreset.keyPlaceholder}
                autoComplete="off"
                className="w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] py-2.5 pl-3.5 pr-10 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? '隐藏 Key' : '显示 Key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--muted)] hover:text-[var(--ink)]"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="rp-model" className="block text-xs font-medium text-[var(--muted)]">
              模型名称（Model）
            </label>
            <input
              id="rp-model"
              type="text"
              value={draft.model}
              onChange={(e) => {
                setTestResult(null);
                setDraft((p) => ({ ...p, model: e.target.value }));
              }}
              placeholder="例如 gemini-3.8-flash / deepseek-chat / gpt-4o-mini"
              className="mt-1.5 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
            {activePreset.modelHints.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {activePreset.modelHints.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, model: m }))}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                      draft.model === m
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
            {draft.providerId === 'gemini' && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
                默认 <code className="rounded bg-[var(--raised)] px-1">gemini-3.8-flash</code>（带免费额度且纠错准确，已自动开启低延迟推理）；追求极致响应速度可选 <code className="rounded bg-[var(--raised)] px-1">gemini-3.1-flash-lite</code>。
              </p>
            )}
          </div>
        </div>

        {/* Voice Playback & Call Mode Preferences */}
        <div className="mt-5 space-y-3 border-t border-[var(--line)] pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--muted)]">AI 语速</span>
            <div className="flex gap-1.5">
              {[
                { rate: 0.8, label: '慢速 0.8x' },
                { rate: 0.94, label: '自然 0.95x' },
                { rate: 1.08, label: '偏快 1.1x' }
              ].map((item) => (
                <button
                  key={item.rate}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, speechRate: item.rate }))}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${
                    Math.abs(draft.speechRate - item.rate) < 0.05
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                      : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--ink)]">自动连麦（语音通话模式）</div>
              <div className="text-[11px] text-[var(--muted)]">AI 说完后自动开麦听你说，停顿后自动发送</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.handsFree}
              onClick={() => setDraft((p) => ({ ...p, handsFree: !p.handsFree }))}
              className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                draft.handsFree ? 'bg-[var(--accent)] justify-end' : 'bg-[var(--line-strong)] justify-start'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-[var(--surface)] shadow-xs" />
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowAdvancedAudio((v) => !v)}
              className="text-xs text-[var(--accent)] hover:underline"
            >
              {showAdvancedAudio ? '收起高级语音接口选项' : '高级：开启 Whisper 语音识别 / API 高清人声（可选）'}
            </button>

            {showAdvancedAudio && (
              <div className="mt-2.5 space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs">
                <label className="flex items-center justify-between gap-3">
                  <span className="text-[var(--ink-soft)]">使用 API Whisper 识别语音（/audio/transcriptions）</span>
                  <input
                    type="checkbox"
                    checked={draft.useApiStt}
                    onChange={(e) => setDraft((p) => ({ ...p, useApiStt: e.target.checked }))}
                    className="accent-[var(--accent)]"
                  />
                </label>
                {draft.useApiStt && (
                  <input
                    type="text"
                    value={draft.sttModel}
                    onChange={(e) => setDraft((p) => ({ ...p, sttModel: e.target.value }))}
                    placeholder="whisper-1 或 whisper-large-v3-turbo"
                    className="w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
                  />
                )}

                <label className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[var(--ink-soft)]">使用 API 语音合成（/audio/speech）</span>
                  <input
                    type="checkbox"
                    checked={draft.useApiTts}
                    onChange={(e) => setDraft((p) => ({ ...p, useApiTts: e.target.checked }))}
                    className="accent-[var(--accent)]"
                  />
                </label>
                {draft.useApiTts && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={draft.ttsModel}
                      onChange={(e) => setDraft((p) => ({ ...p, ttsModel: e.target.value }))}
                      placeholder="tts-1"
                      className="rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
                    />
                    <input
                      type="text"
                      value={draft.ttsVoice}
                      onChange={(e) => setDraft((p) => ({ ...p, ttsVoice: e.target.value }))}
                      placeholder="alloy / nova / echo"
                      className="rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Test Feedback */}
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

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={!ready || testing}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-4 py-2.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-45"
          >
            {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {testing ? '测试中…' : '测试连接'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={handleSave}
              className="rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
