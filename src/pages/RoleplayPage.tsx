import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  KeyRound,
  Mic,
  Plus,
  Trash2
} from 'lucide-react';
import type {
  RoleplayApiConfig,
  RoleplayCategory,
  RoleplayDifficulty,
  RoleplayHistoryItem,
  RoleplayScenario
} from '../types/roleplay';
import {
  BUILTIN_SCENARIOS,
  DIFFICULTY_META,
  ROLEPLAY_CATEGORIES,
  deleteCustomScenario,
  loadCustomScenarios,
  saveCustomScenario
} from '../lib/roleplayScenarios';
import {
  appendRoleplayHistory,
  getProviderPreset,
  isApiConfigReady,
  loadRoleplayApiConfig,
  loadRoleplayHistory,
  saveRoleplayApiConfig
} from '../lib/roleplayConfig';
import { RoleplayApiModal } from '../components/RoleplayApiModal';
import { CustomScenarioModal } from '../components/CustomScenarioModal';
import { RoleplayRoom } from '../components/RoleplayRoom';

interface RoleplayPageProps {
  challengeWords: string[];
}

export function RoleplayPage({ challengeWords }: RoleplayPageProps) {
  const [apiConfig, setApiConfig] = useState<RoleplayApiConfig>(() => loadRoleplayApiConfig());
  const [customScenarios, setCustomScenarios] = useState<RoleplayScenario[]>(() => loadCustomScenarios());
  const [history, setHistory] = useState<RoleplayHistoryItem[]>(() => loadRoleplayHistory());

  const [category, setCategory] = useState<'all' | RoleplayCategory>('all');
  const [difficulty, setDifficulty] = useState<RoleplayDifficulty>('B1');
  const [activeScenario, setActiveScenario] = useState<RoleplayScenario | null>(null);
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const allScenarios = useMemo(
    () => [...customScenarios, ...BUILTIN_SCENARIOS],
    [customScenarios]
  );

  const filteredScenarios = useMemo(() => {
    if (category === 'all') return allScenarios;
    return allScenarios.filter((s) => s.category === category);
  }, [allScenarios, category]);

  const apiReady = isApiConfigReady(apiConfig);
  const providerLabel = getProviderPreset(apiConfig.providerId).label;

  function handleSaveConfig(next: RoleplayApiConfig) {
    const saved = saveRoleplayApiConfig(next);
    setApiConfig(saved);
  }

  function handlePatchConfig(patch: Partial<RoleplayApiConfig>) {
    const saved = saveRoleplayApiConfig({ ...apiConfig, ...patch });
    setApiConfig(saved);
  }

  function handleCreateCustom(scenario: RoleplayScenario) {
    const next = saveCustomScenario(scenario);
    setCustomScenarios(next);
    setDifficulty(scenario.difficulty);
    setActiveScenario(scenario);
  }

  function handleDeleteCustom(id: string) {
    setCustomScenarios(deleteCustomScenario(id));
  }

  function handleSaveHistory(item: RoleplayHistoryItem) {
    setHistory(appendRoleplayHistory(item));
  }

  if (activeScenario) {
    return (
      <>
        <RoleplayRoom
          key={`${activeScenario.id}-${difficulty}`}
          scenario={activeScenario}
          difficulty={difficulty}
          config={apiConfig}
          challengeWords={challengeWords}
          onOpenApiModal={() => setApiModalOpen(true)}
          onUpdateConfig={handlePatchConfig}
          onSaveHistory={handleSaveHistory}
          onExit={() => setActiveScenario(null)}
        />
        <RoleplayApiModal
          open={apiModalOpen}
          config={apiConfig}
          onClose={() => setApiModalOpen(false)}
          onSave={handleSaveConfig}
        />
      </>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">情景口语</h1>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setApiModalOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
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
            {apiReady ? `${providerLabel} · 已连接` : '配置我的 API'}
          </button>

          <button
            type="button"
            onClick={() => setCustomModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            自定义场景
          </button>
        </div>
      </div>

      {/* First-time API Setup Prompt */}
      {!apiReady && (
        <section className="flex flex-col gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--ink)]">接入你的 AI API，开启真实语音情景演练</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)]">
                已默认预设 Gemini 3.8 Flash（支持免费额度、低延迟推理与实时语音纠错），也支持 DeepSeek、OpenAI、硅基流动、智谱 GLM、Kimi 或本地 Ollama。密钥仅存本地。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setApiModalOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-[var(--cta-bg)] px-4 py-2.5 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 sm:self-center"
          >
            立即配置 API
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Filter Bar: Categories + Speaking Difficulty */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="口语场景分类">
          {ROLEPLAY_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1 text-xs">
          {(['A2', 'B1', 'B2', 'C1'] as RoleplayDifficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDifficulty(d)}
              title={DIFFICULTY_META[d].label}
              className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                difficulty === d
                  ? 'bg-[var(--raised)] text-[var(--ink)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* Scenario Grid */}
      {filteredScenarios.length === 0 ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--muted)]">
          暂无自定义场景，点击右上角「自定义场景」即可创建。
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {filteredScenarios.map((scenario) => (
            <article
              key={scenario.id}
              className="group flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--line-strong)]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-serif-display text-lg font-semibold text-[var(--ink)]">
                    {scenario.title}
                  </h2>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-soft)]">
                      {scenario.difficulty}
                    </span>
                    {scenario.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(scenario.id)}
                        aria-label={`删除 ${scenario.title}`}
                        className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--warn)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">
                  {scenario.setting}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {scenario.missions.slice(0, 2).map((m, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--muted)]"
                    >
                      {m}
                    </span>
                  ))}
                  {scenario.missions.length > 2 && (
                    <span className="rounded-lg bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                      +{scenario.missions.length - 2} 项任务
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-3.5">
                <span className="text-xs text-[var(--muted)]">对话角色：{scenario.aiRoleZh}</span>
                <button
                  type="button"
                  onClick={() => setActiveScenario(scenario)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[var(--cta-bg)] px-3.5 py-2 text-xs font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-[0.985]"
                >
                  <Mic className="h-3.5 w-3.5" />
                  进入场景
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Recent Practice History */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
            <Clock className="h-3.5 w-3.5" />
            最近口语演练记录
          </div>
          <div className="mt-3 divide-y divide-[var(--line)]">
            {history.slice(0, 5).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[var(--ink)]">{item.scenarioTitle}</span>
                  <span className="rounded bg-[var(--raised)] px-1.5 py-0.5 text-[11px] text-[var(--ink-soft)]">
                    {item.difficulty}
                  </span>
                  <span className="text-[var(--muted)]">
                    {item.turnCount} 轮 · 任务 {item.completedMissions}/{item.totalMissions}
                  </span>
                </div>
                {item.overallScore != null && (
                  <span className="font-semibold text-[var(--ok)] tabular-nums">{item.overallScore} 分</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <RoleplayApiModal
        open={apiModalOpen}
        config={apiConfig}
        onClose={() => setApiModalOpen(false)}
        onSave={handleSaveConfig}
      />
      <CustomScenarioModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onCreate={handleCreateCustom}
      />
    </div>
  );
}
