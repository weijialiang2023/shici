import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import type { ApiProviderPresetId, RoleplayApiConfig } from '../types/roleplay';
import {
  AGENT_CONFIG_PROMPT,
  API_PROVIDER_PRESETS,
  DEFAULT_BAILIAN_REALTIME_MODEL,
  deleteRoleplayApiConfigFromCloud,
  getDefaultRtcProxyUrl,
  getProviderPreset,
  getRoleplayApiStorageScope,
  isApiConfigReady,
  isLocalEndpoint,
  isRoleplayCloudSyncEnabled,
  isSecureEndpointUrl,
  maskApiKey,
  parseAgentConfigSnippet,
  pushRoleplayApiConfigToCloud,
  setRoleplayCloudSyncEnabled,
  syncRoleplayApiConfigFromCloud,
  type ApiKeyStorageScope
} from '../lib/roleplayConfig';
import { getSupabase } from '../lib/supabase';
import { BAILIAN_REALTIME_VOICES, GEMINI_NEURAL_VOICES, isGeminiApiConfig } from '../lib/voiceEngine';
import { testApiConnection, type ApiTestResult } from '../lib/roleplayAi';

export type ApiModalTab = 'manual' | 'agent';

interface RoleplayApiModalProps {
  open: boolean;
  initialTab?: ApiModalTab;
  config: RoleplayApiConfig;
  hasSupabaseSession?: boolean;
  onClose: () => void;
  onSave: (next: RoleplayApiConfig, scope: ApiKeyStorageScope) => void;
  onClear?: () => void;
}

export function RoleplayApiModal({
  open,
  initialTab = 'manual',
  config,
  hasSupabaseSession = false,
  onClose,
  onSave,
  onClear
}: RoleplayApiModalProps) {
  const [tab, setTab] = useState<ApiModalTab>(initialTab);
  const [draft, setDraft] = useState<RoleplayApiConfig>(config);
  const [storageScope, setStorageScope] = useState<ApiKeyStorageScope>(() => getRoleplayApiStorageScope());
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(config.providerId === 'custom');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ApiTestResult | null>(null);

  // Agent-assisted setup state
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [agentText, setAgentText] = useState('');
  const [clipboardErr, setClipboardErr] = useState<string | null>(null);

  // Opt-in client-encrypted cloud sync state (strictly OFF by default)
  const [cloudOptIn, setCloudOptIn] = useState<boolean>(() => isRoleplayCloudSyncEnabled());
  const [syncPassphrase, setSyncPassphrase] = useState('');
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudSyncMsg, setCloudSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Sync draft & active tab synchronously on open transition to avoid a 1-frame flash
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setTab(initialTab);
      setDraft(config);
      setStorageScope(getRoleplayApiStorageScope());
      setTestResult(null);
      setShowAdvanced(config.providerId === 'custom');
      setAgentText('');
      setClipboardErr(null);
      setCopiedPrompt(false);
    }
  }

  const parsedAgent = useMemo(() => {
    if (!agentText.trim()) return null;
    return parseAgentConfigSnippet(agentText, draft);
  }, [agentText, draft]);

  if (!open) return null;

  const activePreset = getProviderPreset(draft.providerId);
  const defaultRtcProxyUrl = getDefaultRtcProxyUrl();
  const hasSavedConfig =
    isApiConfigReady(config, hasSupabaseSession) || Boolean(config.apiKey.trim());
  const endpointInsecure = Boolean(draft.baseUrl.trim()) && !isSecureEndpointUrl(draft.baseUrl);
  const rtcProxyInsecure =
    Boolean(draft.rtcProxyUrl?.trim()) && !isSecureEndpointUrl(draft.rtcProxyUrl || '');
  const isCustomRemoteEndpoint =
    draft.providerId === 'custom' &&
    Boolean(draft.baseUrl.trim()) &&
    isSecureEndpointUrl(draft.baseUrl) &&
    !isLocalEndpoint(draft.baseUrl);
  const isBailian = draft.providerId === 'bailian';
  const isHostedOnlyBailian = isBailian && Boolean(draft.useHostedRealtime) && !draft.apiKey.trim();
  const ready = !rtcProxyInsecure && isApiConfigReady(draft, hasSupabaseSession);

  function selectProvider(id: ApiProviderPresetId) {
    const preset = getProviderPreset(id);
    setTestResult(null);
    if (id === 'custom') setShowAdvanced(true);
    setDraft((prev) => ({
      ...prev,
      providerId: id,
      baseUrl: id === 'custom' ? prev.baseUrl : preset.baseUrl,
      model: id === 'custom' ? prev.model : preset.defaultModel,
      // Always reset provider-specific TTS / realtime fields to prevent cross-provider model mismatch
      ttsModel: preset.defaultTtsModel ?? '',
      ttsVoice: 'auto',
      realtimeModel: preset.defaultRealtimeModel ?? prev.realtimeModel ?? DEFAULT_BAILIAN_REALTIME_MODEL,
      realtimeVoice: 'auto',
      useHostedRealtime: id === 'bailian' ? prev.useHostedRealtime : false
    }));
  }

  async function runConnectionTest(targetConfig: RoleplayApiConfig) {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await testApiConnection(targetConfig));
    } finally {
      setTesting(false);
    }
  }

  async function handleCopyAgentPrompt() {
    setClipboardErr(null);
    try {
      await navigator.clipboard.writeText(AGENT_CONFIG_PROMPT);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      setClipboardErr('浏览器限制了自动复制，请长按上方指令框手动复制。');
    }
  }

  async function handlePasteFromClipboard() {
    setClipboardErr(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardErr('剪贴板为空，请先复制智能体返回的配置。');
        return;
      }
      setAgentText(text);
    } catch {
      setClipboardErr('无法直接读取剪贴板，请点进下方输入框手动粘贴（Cmd+V / 长按粘贴）。');
    }
  }

  function handleApplyAgentConfig(saveImmediately: boolean) {
    if (!parsedAgent || !parsedAgent.ok) return;
    setDraft(parsedAgent.config);
    setTestResult(null);
    if (saveImmediately) {
      onSave(parsedAgent.config, storageScope);
      onClose();
    } else {
      setTab('manual');
      void runConnectionTest(parsedAgent.config);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="配置口语对话 API"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl sm:p-6">
        {/* Header */}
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

        {/* Mode Switcher: Manual vs Let Your Agent Configure */}
        <div
          role="tablist"
          aria-label="配置方式"
          className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'manual'}
            onClick={() => setTab('manual')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'manual'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            手动填写
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'agent'}
            onClick={() => setTab('agent')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'agent'
                ? 'bg-[var(--surface)] text-[var(--accent)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            让你的智能体配置
          </button>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-xs leading-relaxed text-[var(--muted)]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--ok)]" aria-hidden="true" />
          <span>
            {hasSupabaseSession
              ? '密钥默认仅存本机浏览器（不自动上传云端）。如需跨设备同步，请在下方主动开启「客户端加密云同步」。'
              : isBailian
                ? '密钥默认仅存本机浏览器；WebRTC 建连仅无状态透传一次 SDP 握手，音频直连阿里云北京节点。'
                : '密钥默认仅存本机浏览器，直连所选 HTTPS 接口，下次打开无需重新填写。'}
          </span>
        </p>

        {tab === 'manual' ? (
          <>
            {/* Concise 1-Step Hint */}
            <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink-soft)]">
              <strong className="font-medium text-[var(--ink)]">
                {activePreset.voiceCapability === 'realtime'
                  ? '国内低延迟推荐：'
                  : activePreset.voiceCapability === 'direct_audio'
                    ? '海外语音对话：'
                    : '文字实战模式：'}
              </strong>
              {activePreset.voiceCapability === 'realtime'
                ? `默认使用 ${activePreset.defaultRealtimeModel}（WebRTC 端到端实时语音，延迟约 0.4–0.7s），并自动搭配 ${activePreset.defaultModel} 生成课后复盘与表达点评。`
                : activePreset.voiceCapability === 'direct_audio'
                  ? `接口地址与推荐模型（${activePreset.defaultModel}）已自动填好，贴入 API Key → 测试连接 → 保存即可。`
                  : `支持打字实战与 AI 复盘（默认 ${activePreset.defaultModel || '自定义'}）；如需真人实时语音通话，请选择阿里云百炼或 Gemini。`}
            </div>

            {/* Provider Presets */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                <span>选择服务商</span>
                <span className="text-[11px] font-normal text-[var(--accent)]">
                  {activePreset.capabilityBadge}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {API_PROVIDER_PRESETS.map((preset) => {
                  const active = draft.providerId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectProvider(preset.id)}
                      className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                      }`}
                    >
                      {preset.voiceCapability === 'realtime' && (
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hosted Bailian Option when Supabase SDP Relay is available */}
            {isBailian && defaultRtcProxyUrl && (
              <label className="mt-3.5 flex min-h-[40px] cursor-pointer items-start gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/40 px-3 py-2.5 text-xs text-[var(--ink-soft)]">
                <input
                  type="checkbox"
                  checked={Boolean(draft.useHostedRealtime)}
                  onChange={(e) => setDraft((p) => ({ ...p, useHostedRealtime: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                />
                <span>
                  <span className="font-medium text-[var(--ink)]">
                    使用拾词登录账号免密钥体验国内实时语音
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
                    {hasSupabaseSession
                      ? '已检测到登录会话：勾选后可不填 API Key 直接发起百炼 WebRTC 实时通话（受服务端每日额度限制）。'
                      : '需先在「统计/设置」页登录拾词账号后才可免 Key 体验；未登录时请填写下方个人百炼 Key。'}
                  </span>
                </span>
              </label>
            )}

            {/* API Key */}
            <div className="mt-4">
              <label htmlFor="rp-api-key" className="block text-xs font-medium text-[var(--muted)]">
                API Key{isHostedOnlyBailian ? '（可选，填个人 Key 不受托管额度限制）' : ''}
              </label>
              <div className="relative mt-1.5">
                <input
                  id="rp-api-key"
                  type={showKey ? 'text' : 'password'}
                  value={draft.apiKey}
                  onChange={(e) => setDraft((p) => ({ ...p, apiKey: e.target.value }))}
                  placeholder={activePreset.keyPlaceholder}
                  autoComplete="off"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] py-2.5 pl-3.5 pr-12 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                  className="absolute right-0.5 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--ink)]"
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
                className="inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
                {showAdvanced ? '收起高级设置' : '高级设置（声线 / 实时模型 / 接口地址）'}
              </button>

              {showAdvanced && (
                <div className="mt-2 space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
                  {isBailian && (
                    <>
                      <div>
                        <label htmlFor="rp-rt-model" className="block text-xs font-medium text-[var(--muted)]">
                          实时语音模型（WebRTC）
                        </label>
                        <input
                          id="rp-rt-model"
                          type="text"
                          value={draft.realtimeModel || DEFAULT_BAILIAN_REALTIME_MODEL}
                          onChange={(e) => setDraft((p) => ({ ...p, realtimeModel: e.target.value }))}
                          placeholder="qwen3-omni-flash-realtime"
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                        />
                      </div>

                      <div>
                        <label htmlFor="rp-rt-voice" className="block text-xs font-medium text-[var(--muted)]">
                          百炼实时声线
                        </label>
                        <select
                          id="rp-rt-voice"
                          value={draft.realtimeVoice || 'auto'}
                          onChange={(e) => setDraft((p) => ({ ...p, realtimeVoice: e.target.value }))}
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                        >
                          {BAILIAN_REALTIME_VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="rp-workspace-id" className="block text-xs font-medium text-[var(--muted)]">
                          百炼业务空间 ID（Workspace ID，可选）
                        </label>
                        <input
                          id="rp-workspace-id"
                          type="text"
                          value={draft.workspaceId || ''}
                          onChange={(e) => setDraft((p) => ({ ...p, workspaceId: e.target.value }))}
                          placeholder="如 llm-xxxx（留空则走默认或服务端配置）"
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                        />
                      </div>

                      <div>
                        <label htmlFor="rp-rtc-proxy" className="block text-xs font-medium text-[var(--muted)]">
                          WebRTC SDP 握手地址（可选，留空自动复用 Supabase 函数）
                        </label>
                        <input
                          id="rp-rtc-proxy"
                          type="url"
                          value={draft.rtcProxyUrl || ''}
                          onChange={(e) => setDraft((p) => ({ ...p, rtcProxyUrl: e.target.value }))}
                          placeholder={
                            defaultRtcProxyUrl || 'https://<project>.supabase.co/functions/v1/roleplay-rtc-session'
                          }
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                        />
                        {rtcProxyInsecure && (
                          <p className="mt-1 text-xs text-[var(--warn)]">
                            中转地址必须使用 https://（或本机 localhost）。
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  <div>
                    <label htmlFor="rp-base-url" className="block text-xs font-medium text-[var(--muted)]">
                      {isBailian ? '文本点评/复盘 Base URL' : 'Base URL'}
                    </label>
                    <input
                      id="rp-base-url"
                      type="url"
                      value={draft.baseUrl}
                      onChange={(e) => setDraft((p) => ({ ...p, baseUrl: e.target.value }))}
                      placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                    />
                    {endpointInsecure && (
                      <p className="mt-1 text-xs text-[var(--warn)]">
                        非本机地址必须使用 https://，避免密钥明文传输。
                      </p>
                    )}
                    {isCustomRemoteEndpoint && (
                      <p className="mt-1 text-xs text-[var(--amber)]">
                        提醒：保存后密钥将直接发往你填写的自定义域名，请确认该接口可信并建议使用带额度上限的子 Key。
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="rp-model" className="block text-xs font-medium text-[var(--muted)]">
                      {isBailian ? '文本点评/复盘模型' : '模型名称'}
                    </label>
                    <input
                      id="rp-model"
                      type="text"
                      value={draft.model}
                      onChange={(e) => setDraft((p) => ({ ...p, model: e.target.value }))}
                      placeholder="如 qwen-flash / gemini-3.5-flash-lite / deepseek-chat"
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                    />
                  </div>

                  <label className="flex min-h-[40px] items-center justify-between text-xs text-[var(--ink-soft)]">
                    <span>AI 回复后自动朗读</span>
                    <input
                      type="checkbox"
                      checked={draft.autoSpeak}
                      onChange={(e) => setDraft((p) => ({ ...p, autoSpeak: e.target.checked }))}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>

                  {(isGeminiApiConfig(draft) || draft.providerId === 'openai') && (
                    <>
                      <label className="flex min-h-[40px] items-center justify-between text-xs text-[var(--ink-soft)]">
                        <span>启用真人神经语音（更像真人说话）</span>
                        <input
                          type="checkbox"
                          checked={draft.useApiTts !== false}
                          onChange={(e) => setDraft((p) => ({ ...p, useApiTts: e.target.checked }))}
                          className="h-4 w-4 accent-[var(--accent)]"
                        />
                      </label>

                      {draft.useApiTts !== false && (
                        <div>
                          <label htmlFor="rp-tts-model" className="block text-xs font-medium text-[var(--muted)]">
                            语音合成模型（TTS Model）
                          </label>
                          <input
                            id="rp-tts-model"
                            type="text"
                            value={draft.ttsModel || ''}
                            onChange={(e) => setDraft((p) => ({ ...p, ttsModel: e.target.value }))}
                            placeholder={isGeminiApiConfig(draft) ? 'gemini-3.8-flash-lite-tts' : 'tts-1'}
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                          />
                        </div>
                      )}

                      {isGeminiApiConfig(draft) && draft.useApiTts !== false && (
                        <div>
                          <label htmlFor="rp-tts-voice" className="block text-xs font-medium text-[var(--muted)]">
                            AI 真人声线
                          </label>
                          <select
                            id="rp-tts-voice"
                            value={draft.ttsVoice || 'auto'}
                            onChange={(e) => setDraft((p) => ({ ...p, ttsVoice: e.target.value }))}
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
                          >
                            {GEMINI_NEURAL_VOICES.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </>
                  )}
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

            <label className="mt-3.5 flex min-h-[40px] cursor-pointer items-start gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={storageScope === 'local'}
                onChange={(e) => setStorageScope(e.target.checked ? 'local' : 'session')}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
              />
              <span>
                <span className="font-medium text-[var(--ink)]">持久保存在本设备</span>
                <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
                  不勾选则仅保存在当前标签页会话中，关闭页面后自动销毁（公共设备推荐）
                </span>
              </span>
            </label>

            <p className="mt-2 rounded-lg border border-[var(--line)] bg-[var(--bg)]/60 px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
              安全提示：浏览器本地存储仍面临 XSS、恶意扩展或共享设备物理访问风险；建议仅使用低额专用密钥，公共电脑请取消勾选「持久保存」并在用后一键清除。
            </p>

            {hasSupabaseSession && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-xs">
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={cloudOptIn}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setCloudOptIn(next);
                      setRoleplayCloudSyncEnabled(next);
                      setCloudSyncMsg(null);
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                  />
                  <span>
                    <span className="font-medium text-[var(--ink)]">主动加密同步至云端账号（默认关闭）</span>
                    <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
                      使用本机 AES-256-GCM 加密后再上传，服务端仅存密文，口令不会发送到服务器。
                    </span>
                  </span>
                </label>

                {cloudOptIn && (
                  <div className="space-y-2 border-t border-[var(--line)] pt-2">
                    <input
                      type="password"
                      value={syncPassphrase}
                      onChange={(e) => setSyncPassphrase(e.target.value)}
                      placeholder="输入至少 6 位同步口令（仅本机加解密）"
                      className="min-h-[38px] w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={cloudSyncBusy || !ready || syncPassphrase.trim().length < 6}
                        onClick={() => {
                          setCloudSyncBusy(true);
                          setCloudSyncMsg(null);
                          void getSupabase()
                            .then(async (client) => {
                              if (!client) {
                                setCloudSyncMsg({ ok: false, text: '云服务暂不可用。' });
                                return;
                              }
                              const { data } = await client.auth.getSession();
                              const uid = data.session?.user?.id;
                              if (!uid) {
                                setCloudSyncMsg({ ok: false, text: '请先登录云端账号。' });
                                return;
                              }
                              const res = await pushRoleplayApiConfigToCloud(client, uid, draft, syncPassphrase);
                              setCloudSyncMsg(
                                res.ok
                                  ? { ok: true, text: '已使用 AES-256-GCM 加密上传至云端。' }
                                  : { ok: false, text: res.error || '加密上传失败。' }
                              );
                            })
                            .finally(() => setCloudSyncBusy(false));
                        }}
                        className="min-h-[36px] rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-3 text-[11px] font-medium text-[var(--accent)] disabled:opacity-45"
                      >
                        加密上传至云端
                      </button>
                      <button
                        type="button"
                        disabled={cloudSyncBusy || syncPassphrase.trim().length < 6}
                        onClick={() => {
                          setCloudSyncBusy(true);
                          setCloudSyncMsg(null);
                          void getSupabase()
                            .then(async (client) => {
                              if (!client) {
                                setCloudSyncMsg({ ok: false, text: '云服务暂不可用。' });
                                return;
                              }
                              const { data } = await client.auth.getSession();
                              const uid = data.session?.user?.id;
                              if (!uid) {
                                setCloudSyncMsg({ ok: false, text: '请先登录云端账号。' });
                                return;
                              }
                              const res = await syncRoleplayApiConfigFromCloud(client, uid, syncPassphrase);
                              if (res.status === 'decrypted' && res.config) {
                                setDraft(res.config);
                                setCloudSyncMsg({ ok: true, text: '已用口令解密恢复到本机。' });
                              } else if (res.status === 'none') {
                                setCloudSyncMsg({ ok: false, text: '云端尚无已保存的加密密钥。' });
                              } else {
                                setCloudSyncMsg({ ok: false, text: res.error || '解密失败，请核对口令。' });
                              }
                            })
                            .finally(() => setCloudSyncBusy(false));
                        }}
                        className="min-h-[36px] rounded-lg border border-[var(--line-strong)] px-3 text-[11px] text-[var(--ink)] disabled:opacity-45"
                      >
                        用口令从云端恢复
                      </button>
                      <button
                        type="button"
                        disabled={cloudSyncBusy}
                        onClick={() => {
                          setCloudSyncBusy(true);
                          void getSupabase()
                            .then(async (client) => {
                              const { data } = (await client?.auth.getSession()) ?? { data: { session: null } };
                              const uid = data.session?.user?.id;
                              if (client && uid) await deleteRoleplayApiConfigFromCloud(client, uid);
                              onClear?.();
                              setCloudOptIn(false);
                              setSyncPassphrase('');
                              setCloudSyncMsg({ ok: true, text: '已清除本机与云端密钥。' });
                            })
                            .finally(() => setCloudSyncBusy(false));
                        }}
                        className="min-h-[36px] rounded-lg border border-[var(--warn)]/40 px-3 text-[11px] text-[var(--warn)]"
                      >
                        一键清除本机与云端
                      </button>
                    </div>
                  </div>
                )}
                {cloudSyncMsg && (
                  <p className={cloudSyncMsg.ok ? 'text-[11px] text-[var(--ok)]' : 'text-[11px] text-[var(--warn)]'}>
                    {cloudSyncMsg.text}
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {!isHostedOnlyBailian && (
                  <button
                    type="button"
                    disabled={!ready || testing}
                    onClick={() => void runConnectionTest(draft)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-45"
                  >
                    {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {testing ? '测试中…' : '测试连接'}
                  </button>
                )}
                {hasSavedConfig && onClear && (
                  <button
                    type="button"
                    onClick={() => {
                      onClear();
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-2 text-xs text-[var(--warn)] hover:bg-[var(--raised)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    清空
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={!ready}
                onClick={() => {
                  onSave(draft, storageScope);
                  onClose();
                }}
                className="min-h-[44px] rounded-xl bg-[var(--cta-bg)] px-5 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
              >
                保存配置
              </button>
            </div>
          </>
        ) : (
          /* Agent-Assisted Configuration Tab */
          <div className="mt-3.5 space-y-3.5">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--ink)]">第 1 步 · 复制指令给智能体</span>
                <button
                  type="button"
                  onClick={() => void handleCopyAgentPrompt()}
                  className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)] hover:opacity-90"
                >
                  {copiedPrompt ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
                  {copiedPrompt ? '已复制' : '复制指令'}
                </button>
              </div>
              <pre className="mt-2 max-h-28 overflow-y-auto whitespace-pre-wrap break-all rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--ink-soft)]">
                {AGENT_CONFIG_PROMPT}
              </pre>
              <p className="mt-1.5 text-[11px] text-[var(--muted)]">
                支持 Antigravity、Claude、Codex、Cursor、OpenClaw 等任意智能体。
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="rp-agent-input" className="text-xs font-semibold text-[var(--ink)]">
                  第 2 步 · 粘贴回复自动识别
                </label>
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-[var(--line-strong)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                >
                  <ClipboardPaste className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  一键粘贴
                </button>
              </div>
              <textarea
                id="rp-agent-input"
                rows={3}
                value={agentText}
                onChange={(e) => {
                  setAgentText(e.target.value);
                  setClipboardErr(null);
                }}
                placeholder="粘贴 JSON、.env（如 DASHSCOPE_API_KEY=... 或 GEMINI_API_KEY=...）或密钥"
                className="mt-2 w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] p-2.5 font-mono text-base leading-snug text-[var(--ink)] outline-none focus:border-[var(--accent)] sm:text-xs"
              />
              {clipboardErr && <p className="mt-1.5 text-xs text-[var(--warn)]">{clipboardErr}</p>}
            </div>

            {/* Live Parsed Preview */}
            {parsedAgent && (
              parsedAgent.ok ? (
                <div className="rounded-xl border border-[var(--ok)]/35 bg-[var(--ok)]/10 p-3 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-[var(--ok)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    已自动识别配置：{parsedAgent.summary}
                  </div>
                  <dl className="mt-1.5 space-y-1 text-[var(--ink-soft)]">
                    <div className="flex justify-between gap-2">
                      <dt className="shrink-0 text-[var(--muted)]">接口</dt>
                      <dd className="truncate font-mono text-[var(--ink)]">{parsedAgent.config.baseUrl}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="shrink-0 text-[var(--muted)]">模型</dt>
                      <dd className="font-mono text-[var(--ink)]">{parsedAgent.config.model}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="shrink-0 text-[var(--muted)]">密钥</dt>
                      <dd className="font-mono text-[var(--ink)]">{maskApiKey(parsedAgent.config.apiKey)}</dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-3 py-2 text-xs text-[var(--warn)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{parsedAgent.error}</span>
                </div>
              )
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                disabled={!parsedAgent?.ok}
                onClick={() => handleApplyAgentConfig(false)}
                className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-40"
              >
                填入并测试连接
              </button>
              <button
                type="button"
                disabled={!parsedAgent?.ok}
                onClick={() => handleApplyAgentConfig(true)}
                className="min-h-[44px] rounded-xl bg-[var(--cta-bg)] px-5 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
              >
                应用并保存
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
