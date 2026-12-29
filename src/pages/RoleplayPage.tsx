import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Ear,
  Gauge,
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
import { DEFAULT_ROLEPLAY_API_CONFIG } from '../lib/roleplayConfig';
import { getGuestQuotaSnapshot } from '../lib/hostedRoleplayClient';
import type { MembershipStatus } from '../lib/membership';
import { hasStoredSupabaseSession } from '../lib/supabase';
import { CustomScenarioModal } from '../components/CustomScenarioModal';
import { RoleplayRoom } from '../components/RoleplayRoom';

interface RoleplayPageProps {
  challengeWords: string[];
  preferVocabBonus?: boolean;
  membership: MembershipStatus;
  userEmail: string | null;
  onOpenProModal: (reason?: string) => void;
  onOpenAuth: () => void;
  onActiveSessionChange?: (active: boolean) => void;
  onBackToStudy?: () => void;
}

const HOSTED_ROLEPLAY_CONFIG: RoleplayApiConfig = {
  ...DEFAULT_ROLEPLAY_API_CONFIG,
  apiKey: '',
  useApiTts: true,
  autoSpeak: true,
  handsFree: true
};

const DIFFICULTIES: RoleplayDifficulty[] = ['A2', 'B1', 'B2'];
const SPEECH_RATES: { value: RoleplaySpeechRate; label: string }[] = [
  { value: 0.8, label: '0.8x 慢速' },
  { value: 0.95, label: '0.95x 标准' },
  { value: 1.1, label: '1.1x 真实' }
];

export function RoleplayPage({
  challengeWords,
  preferVocabBonus = false,
  membership,
  userEmail,
  onOpenProModal,
  onOpenAuth,
  onActiveSessionChange,
  onBackToStudy
}: RoleplayPageProps) {
  const [training, setTraining] = useState<RoleplayTrainingSettings>(() => {
    const saved = loadTrainingSettings();
    return preferVocabBonus ? { ...saved, includeVocabBonus: true } : saved;
  });
  const [customScenarios, setCustomScenarios] = useState<RoleplayScenario[]>(() => loadCustomScenarios());
  const [history, setHistory] = useState<Record<string, RoleplayHistoryEntry>>(() => loadRoleplayHistory());
  const [category, setCategory] = useState<'all' | RoleplayCategory | 'custom'>('all');
  const [activeScenario, setActiveScenario] = useState<RoleplayScenario | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  useEffect(() => {
    return () => onActiveSessionChange?.(false);
  }, [onActiveSessionChange]);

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
  const activeChallengeWords = training.includeVocabBonus ? challengeWords : [];
  const guestQuota = getGuestQuotaSnapshot();
  const chatLimit = userEmail ? membership.dailyChatLimit : guestQuota.limit;
  const chatUsed = userEmail ? membership.dailyChatUsed : guestQuota.used;
  const chatRemaining = Math.max(0, chatLimit - chatUsed);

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
      <RoleplayRoom
        key={activeScenario.id}
        scenario={activeScenario}
        config={HOSTED_ROLEPLAY_CONFIG}
        training={training}
        challengeWords={activeChallengeWords}
        membership={membership}
        userEmail={userEmail}
        hasSupabaseSession={hasSupabaseSession}
        onUpdateTraining={updateTraining}
        onOpenProModal={onOpenProModal}
        onOpenAuth={onOpenAuth}
        onCompleteSession={handleSessionComplete}
        onPickRandomScenario={() => handleStartRandom(activeScenario.id)}
        onExitToScenarios={closeScenario}
        onExitToStudy={onBackToStudy}
      />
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
              开箱即练 · AI 模拟
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            真实外语环境应对训练 · 沟通目标 · 突发状况 · 盲听救场
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenProModal()}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium tabular-nums transition-colors ${
            membership.isPro
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--raised)]'
          }`}
        >
          <Crown className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
          {membership.isPro
            ? `拾词 Pro · 剩 ${chatRemaining}/${chatLimit} 轮`
            : userEmail
              ? `免费版 · 剩 ${chatRemaining}/${chatLimit} 轮 · 升级`
              : `体验剩 ${chatRemaining}/${chatLimit} 轮 · 升级 Pro`}
        </button>
      </div>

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

      <CustomScenarioModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onCreate={handleCreateCustom}
      />
    </div>
  );
}
