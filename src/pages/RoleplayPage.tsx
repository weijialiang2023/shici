import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Ear,
  Gauge,
  KeyRound,
  Mic,
  Plus,
  Shuffle,
  Target,
  Trash2,
  Zap
} from 'lucide-react';
import type {
  RoleplayApiConfig,
  RoleplayCategory,
  RoleplayDifficulty,
  RoleplayHistoryEntry,
  RoleplayScenario,
  RoleplaySpeechRate,
  RoleplayTrainingSettings
} from '../types/roleplay';
import {
  BUILTIN_SCENARIOS,
  deleteCustomScenario,
  loadCustomScenarios,
  loadRoleplayHistory,
  loadTrainingSettings,
  pickRandomScenario,
  recordRoleplayCompletion,
  ROLEPLAY_CATEGORIES,
  ROLEPLAY_DIFFICULTY_META,
  saveCustomScenario,
  saveTrainingSettings
} from '../lib/roleplayScenarios';
import {
  clearRoleplayApiConfig,
  deleteRoleplayApiConfigFromCloud,
  getProviderPreset,
  isApiConfigReady,
  loadRoleplayApiConfig,
  ROLEPLAY_CONFIG_UPDATED_EVENT,
  saveRoleplayApiConfig,
  syncRoleplayApiConfigFromCloud,
  type ApiKeyStorageScope
} from '../lib/roleplayConfig';
import { getSupabase, hasStoredSupabaseSession } from '../lib/supabase';
import { RoleplayApiModal, type ApiModalTab } from '../components/RoleplayApiModal';
import { CustomScenarioModal } from '../components/CustomScenarioModal';
import { RoleplayRoom } from '../components/RoleplayRoom';

interface RoleplayPageProps {
  challengeWords: string[];
  preferVocabBonus?: boolean;
  onActiveSessionChange?: (active: boolean) => void;
  onBackToStudy?: () => void;
}

const DIFFICULTIES: RoleplayDifficulty[] = ['A2', 'B1', 'B2'];
const SPEECH_RATES: { value: RoleplaySpeechRate; label: string }[] = [
  { value: 0.8, label: '0.8x 慢速' },
  { value: 0.95, label: '0.95x 标准' },
  { value: 1.1, label: '1.1x 真实' }
];

export function RoleplayPage({
  challengeWords,
  preferVocabBonus = false,
  onActiveSessionChange,
  onBackToStudy
}: RoleplayPageProps) {
  const [apiConfig, setApiConfig] = useState<RoleplayApiConfig>(() => loadRoleplayApiConfig());
  const [training, setTraining] = useState<RoleplayTrainingSettings>(() => {
    const saved = loadTrainingSettings();
    return preferVocabBonus ? { ...saved, includeVocabBonus: true } : saved;
  });
  const [customScenarios, setCustomScenarios] = useState<RoleplayScenario[]>(() => loadCustomScenarios());
  const [history, setHistory] = useState<Record<string, RoleplayHistoryEntry>>(() => loadRoleplayHistory());
  const [category, setCategory] = useState<'all' | RoleplayCategory | 'custom'>('all');
  const [activeScenario, setActiveScenario] = useState<RoleplayScenario | null>(null);
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [apiModalTab, setApiModalTab] = useState<ApiModalTab>('manual');
  const [cloudKeyNotice, setCloudKeyNotice] = useState<string | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  useEffect(() => {
    return () => onActiveSessionChange?.(false);
  }, [onActiveSessionChange]);

  // Keep RoleplayPage in sync when cloud login restores API config or another component updates it
  useEffect(() => {
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<RoleplayApiConfig>).detail;
      if (detail) setApiConfig(detail);
      else setApiConfig(loadRoleplayApiConfig());
    };
    window.addEventListener(ROLEPLAY_CONFIG_UPDATED_EVENT, onUpdated);

    if (hasStoredSupabaseSession()) {
      void getSupabase().then(async (client) => {
        if (!client) return;
        const { data } = await client.auth.getSession();
        const uid = data.session?.user?.id;
        if (uid) {
          const synced = await syncRoleplayApiConfigFromCloud(client, uid);
          if (synced.status === 'decrypted' && synced.config) {
            setApiConfig(synced.config);
            setCloudKeyNotice(null);
          } else if (synced.status === 'needs_passphrase') {
            setCloudKeyNotice('云端已保存加密口语密钥，点击「API」输入口令即可恢复到本机。');
          } else if (synced.status === 'legacy_plaintext') {
            setCloudKeyNotice('检测到旧版云端明文口语密钥，建议在「API」中改为客户端加密上传或一键清除云端副本。');
          }
        }
      });
    }

    return () => {
      window.removeEventListener(ROLEPLAY_CONFIG_UPDATED_EVENT, onUpdated);
    };
  }, []);

  function openScenario(scenario: RoleplayScenario) {
    onActiveSessionChange?.(true);
    setActiveScenario(scenario);
  }

  function closeScenario() {
    onActiveSessionChange?.(false);
    setActiveScenario(null);
  }

  const allScenarios = useMemo(
    () => [...customScenarios, ...BUILTIN_SCENARIOS],
    [customScenarios]
  );

  const filteredScenarios = useMemo(() => {
    if (category === 'all') return allScenarios;
    if (category === 'custom') return customScenarios;
    return allScenarios.filter((s) => s.category === category);
  }, [allScenarios, category, customScenarios]);

  const practicedCount = useMemo(
    () => allScenarios.filter((s) => Boolean(history[s.id])).length,
    [allScenarios, history]
  );

  const hasSupabaseSession = hasStoredSupabaseSession();
  const apiReady = isApiConfigReady(apiConfig, hasSupabaseSession);
  const providerLabel = getProviderPreset(apiConfig.providerId).label;
  const activeChallengeWords = training.includeVocabBonus ? challengeWords : [];

  function openApiModal(tab: ApiModalTab = 'manual') {
    setApiModalTab(tab);
    setApiModalOpen(true);
  }

  function handleSaveConfig(next: RoleplayApiConfig, scope: ApiKeyStorageScope = 'local') {
    const saved = saveRoleplayApiConfig(next, scope);
    setApiConfig(saved);
    // API keys remain local-only by default; cloud sync is strictly opt-in with client-side AES-GCM encryption inside RoleplayApiModal.
  }

  function handleClearConfig() {
    setApiConfig(clearRoleplayApiConfig());
    setCloudKeyNotice(null);
    if (hasStoredSupabaseSession()) {
      void getSupabase().then(async (client) => {
        if (!client) return;
        const { data } = await client.auth.getSession();
        const uid = data.session?.user?.id;
        if (uid) await deleteRoleplayApiConfigFromCloud(client, uid);
      });
    }
  }

  function updateTraining(patch: Partial<RoleplayTrainingSettings>) {
    setTraining((prev) => {
      const next = { ...prev, ...patch };
      return saveTrainingSettings(next);
    });
  }

  function cycleSpeechRate() {
    const idx = SPEECH_RATES.findIndex((r) => r.value === training.speechRate);
    const next = SPEECH_RATES[(idx + 1) % SPEECH_RATES.length].value;
    updateTraining({ speechRate: next });
  }

  function handleCreateCustom(input: Parameters<typeof saveCustomScenario>[0]) {
    const created = saveCustomScenario(input);
    setCustomScenarios((prev) => [created, ...prev]);
    setCategory('custom');
  }

  function handleDeleteCustom(id: string) {
    setCustomScenarios(deleteCustomScenario(id));
  }

  function handleSessionComplete(scenarioId: string, score: number, goalsCompleted: number, totalGoals: number) {
    setHistory(recordRoleplayCompletion(scenarioId, score, goalsCompleted, totalGoals));
  }

  function handleStartRandom(excludeId?: string) {
    const pool = filteredScenarios.length > 0 ? filteredScenarios : allScenarios;
    const picked = pickRandomScenario(pool, {
      excludeId: excludeId ?? activeScenario?.id,
      history
    });
    if (picked) openScenario(picked);
  }

  if (activeScenario) {
    return (
      <>
        <RoleplayRoom
          key={activeScenario.id}
          scenario={activeScenario}
          config={apiConfig}
          training={training}
          challengeWords={activeChallengeWords}
          hasSupabaseSession={hasSupabaseSession}
          onUpdateTraining={updateTraining}
          onOpenApiModal={() => openApiModal('manual')}
          onCompleteSession={handleSessionComplete}
          onPickRandomScenario={() => handleStartRandom(activeScenario.id)}
          onExitToScenarios={closeScenario}
          onExitToStudy={onBackToStudy}
        />
        <RoleplayApiModal
          open={apiModalOpen}
          initialTab={apiModalTab}
          config={apiConfig}
          hasSupabaseSession={hasSupabaseSession}
          onClose={() => setApiModalOpen(false)}
          onSave={handleSaveConfig}
          onClear={handleClearConfig}
        />
      </>
    );
  }

  const currentRateLabel =
    SPEECH_RATES.find((r) => r.value === training.speechRate)?.label ?? '0.95x 标准';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)] sm:text-2xl">
              情景口语
            </h1>
            <span className="rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
              AI 模拟对话 · 非真人
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            真实外语环境应对训练 · 沟通目标 · 突发状况 · 盲听救场
          </p>
        </div>

        <button
          type="button"
          onClick={() => openApiModal('manual')}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
            apiReady
              ? 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--raised)]'
              : 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${apiReady ? 'bg-[var(--ok)]' : 'bg-[var(--amber)]'}`}
            aria-hidden="true"
          />
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          {apiReady ? `${providerLabel} · 已连接` : '配置 AI API'}
        </button>
      </div>

      {cloudKeyNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-3.5 py-2 text-xs text-[var(--amber)]"
        >
          <span>{cloudKeyNotice}</span>
          <button
            type="button"
            onClick={() => setCloudKeyNotice(null)}
            className="shrink-0 font-medium underline"
          >
            知道了
          </button>
        </div>
      )}

      {/* API Setup Banner when unconfigured */}
      {!apiReady && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            <strong className="font-medium text-[var(--ink)]">只需 1 步即可开聊：</strong>
            国内推荐默认 <code className="font-mono text-[var(--ink)]">阿里云百炼</code>（WebRTC 端到端低延迟真人实时语音），也支持 Gemini、OpenAI、DeepSeek 等接口；贴入 API Key 并保存（或让智能体代配）即可开始实时语音通话。
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openApiModal('manual')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
            >
              立即配置 API
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => openApiModal('agent')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              <Bot className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              让你的智能体配置
            </button>
          </div>
        </section>
      )}

      {/* Foreign-Environment Training Controls */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--ink)]">实战环境设置</span>
          {practicedCount > 0 && (
            <span className="text-xs text-[var(--muted)] tabular-nums">
              已演练 {practicedCount} / {allScenarios.length} 个场景
            </span>
          )}
        </div>

        {/* Difficulty Selector */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1">
          {DIFFICULTIES.map((diff) => {
            const active = training.difficulty === diff;
            return (
              <button
                key={diff}
                type="button"
                aria-pressed={active}
                onClick={() => updateTraining({ difficulty: diff })}
                className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {ROLEPLAY_DIFFICULTY_META[diff].label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {ROLEPLAY_DIFFICULTY_META[training.difficulty].hint}
        </p>

        {/* Coping Realism Toggles */}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={training.enableTwist}
            onClick={() => updateTraining({ enableTwist: !training.enableTwist })}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              training.enableTwist
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
            }`}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            突发状况：{training.enableTwist ? '开' : '关'}
          </button>

          <button
            type="button"
            aria-pressed={training.blindListening}
            onClick={() => updateTraining({ blindListening: !training.blindListening })}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              training.blindListening
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
            }`}
          >
            <Ear className="h-3.5 w-3.5" aria-hidden="true" />
            盲听优先：{training.blindListening ? '开' : '关'}
          </button>

          <button
            type="button"
            onClick={cycleSpeechRate}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            语速：{currentRateLabel}
          </button>
        </div>

        {/* Optional vocab carryover (quiet & opt-in) */}
        {challengeWords.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={training.includeVocabBonus}
                onChange={(e) => updateTraining({ includeVocabBonus: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>顺带练近期背过的词（{challengeWords.slice(0, 4).join('、')}）</span>
            </label>
          </div>
        )}
      </section>

      {/* Category Pills + Create Custom Scenario */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="情景分类">
          {ROLEPLAY_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                }`}
              >
                {cat.label}
                {cat.id === 'custom' && customScenarios.length > 0 ? ` (${customScenarios.length})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleStartRandom()}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] transition-opacity hover:opacity-90"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            随机场景
          </button>
          <button
            type="button"
            onClick={() => setCustomModalOpen(true)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            自定义场景
          </button>
        </div>
      </div>

      {/* Scenarios Grid */}
      {filteredScenarios.length === 0 ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm text-[var(--ink-soft)]">还没有自定义外语场景</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            输入你即将面对的真实海外场合，设定目标与突发状况提前模拟。
          </p>
          <button
            type="button"
            onClick={() => setCustomModalOpen(true)}
            className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            创建第一个自定义场景
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredScenarios.map((scenario) => {
            const record = history[scenario.id];
            return (
              <article
                key={scenario.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                        {scenario.difficulty}
                      </span>
                      {scenario.accentLabel && (
                        <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                          {scenario.accentLabel}
                        </span>
                      )}
                      {record && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--ok)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--ok)]">
                          <CheckCircle2 className="h-3 w-3" />
                          最高 {record.bestScore} 分
                        </span>
                      )}
                    </div>

                    {scenario.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(scenario.id)}
                        aria-label={`删除 ${scenario.title}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--warn)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <h2 className="mt-2 font-serif-display text-lg font-semibold text-[var(--ink)]">
                    {scenario.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">
                    {scenario.setting}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3 text-[var(--ink-soft)]" aria-hidden="true" />
                      约 {Math.round((scenario.targetDurationSec ?? 300) / 60)} 分钟
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Target className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                      {scenario.goals.length} 项沟通目标
                    </span>
                    {training.enableTwist && (
                      <span className="inline-flex items-center gap-1">
                        <Zap className="h-3 w-3 text-[var(--amber)]" aria-hidden="true" />
                        含突发状况
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-3">
                  <span className="text-xs text-[var(--muted)]">角色：{scenario.aiRoleZh}</span>
                    <button
                    type="button"
                    onClick={() => openScenario(scenario)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    开始实战
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <RoleplayApiModal
        open={apiModalOpen}
        initialTab={apiModalTab}
        config={apiConfig}
        hasSupabaseSession={hasSupabaseSession}
        onClose={() => setApiModalOpen(false)}
        onSave={handleSaveConfig}
        onClear={handleClearConfig}
      />

      <CustomScenarioModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onCreate={handleCreateCustom}
      />
    </div>
  );
}
