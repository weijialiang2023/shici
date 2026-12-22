import { useMemo, useState } from 'react';
import { ArrowRight, KeyRound, Mic } from 'lucide-react';
import type { RoleplayApiConfig, RoleplayCategory, RoleplayScenario } from '../types/roleplay';
import { BUILTIN_SCENARIOS, ROLEPLAY_CATEGORIES } from '../lib/roleplayScenarios';
import {
  getProviderPreset,
  isApiConfigReady,
  loadRoleplayApiConfig,
  saveRoleplayApiConfig
} from '../lib/roleplayConfig';
import { RoleplayApiModal } from '../components/RoleplayApiModal';
import { RoleplayRoom } from '../components/RoleplayRoom';

interface RoleplayPageProps {
  challengeWords: string[];
  onBackToStudy?: () => void;
}

export function RoleplayPage({ challengeWords, onBackToStudy }: RoleplayPageProps) {
  const [apiConfig, setApiConfig] = useState<RoleplayApiConfig>(() => loadRoleplayApiConfig());
  const [category, setCategory] = useState<'all' | RoleplayCategory>('all');
  const [activeScenario, setActiveScenario] = useState<RoleplayScenario | null>(null);
  const [apiModalOpen, setApiModalOpen] = useState(false);

  const filteredScenarios = useMemo(() => {
    if (category === 'all') return BUILTIN_SCENARIOS;
    return BUILTIN_SCENARIOS.filter((s) => s.category === category);
  }, [category]);

  const apiReady = isApiConfigReady(apiConfig);
  const providerLabel = getProviderPreset(apiConfig.providerId).label;

  function handleSaveConfig(next: RoleplayApiConfig) {
    setApiConfig(saveRoleplayApiConfig(next));
  }

  if (activeScenario) {
    return (
      <>
        <RoleplayRoom
          key={activeScenario.id}
          scenario={activeScenario}
          config={apiConfig}
          challengeWords={challengeWords}
          onOpenApiModal={() => setApiModalOpen(true)}
          onExitToScenarios={() => setActiveScenario(null)}
          onExitToStudy={onBackToStudy}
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
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onBackToStudy && (
            <button
              type="button"
              onClick={onBackToStudy}
              className="min-h-[44px] rounded-xl px-2 text-sm text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              ← 返回背词
            </button>
          )}
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)] sm:text-2xl">
            词境口语巩固
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setApiModalOpen(true)}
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

      {/* Challenge Words from recent study / mistakes */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="text-xs font-medium text-[var(--muted)]">本轮带练词汇（来自近期背诵与易错词）</div>
        {challengeWords.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {challengeWords.map((word) => (
              <span
                key={word}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-1 font-serif-display text-sm font-medium text-[var(--ink)]"
              >
                {word}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-[var(--ink-soft)]">完成背词后，这里会自动带入你刚背过或易错的英语词。</p>
        )}

        {!apiReady && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
            <span className="text-xs text-[var(--ink-soft)]">
              配置自己的模型 Key（如 Gemini、DeepSeek、OpenAI）后即可开始场景对话。
            </span>
            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)]"
            >
              立即配置
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Category Pills */}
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
              className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Scenarios */}
      <div className="grid gap-3 sm:grid-cols-2">
        {filteredScenarios.map((scenario) => (
          <article
            key={scenario.id}
            className="flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]"
          >
            <div>
              <h2 className="font-serif-display text-lg font-semibold text-[var(--ink)]">
                {scenario.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">{scenario.setting}</p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-3">
              <span className="text-xs text-[var(--muted)]">角色：{scenario.aiRoleZh}</span>
              <button
                type="button"
                onClick={() => setActiveScenario(scenario)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                <Mic className="h-3.5 w-3.5" />
                开始对话
              </button>
            </div>
          </article>
        ))}
      </div>

      <RoleplayApiModal
        open={apiModalOpen}
        config={apiConfig}
        onClose={() => setApiModalOpen(false)}
        onSave={handleSaveConfig}
      />
    </div>
  );
}
