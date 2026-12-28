import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  Volume2,
  Zap
} from 'lucide-react';
import type {
  ImprovementCategory,
  RoleplayEndReason,
  RoleplayScenario,
  RoleplaySessionSummary
} from '../types/roleplay';

interface RoleplayReportViewProps {
  scenario: RoleplayScenario;
  summary: RoleplaySessionSummary;
  challengeWords: string[];
  retryingAi: boolean;
  onSpeak: (text: string) => void;
  onRetryAiEvaluation: () => void;
  onRestart: () => void;
  onPickRandomScenario?: () => void;
  onExitToScenarios: () => void;
  onExitToStudy?: () => void;
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function endReasonBadgeLabel(reason?: RoleplayEndReason): string {
  switch (reason) {
    case 'goals_completed':
      return '目标达成 · 自动收尾';
    case 'turn_limit':
      return '达到本场轮次 · 自动收尾';
    case 'time_limit':
      return '5 分钟实战完成';
    case 'natural':
      return '对话自然收尾';
    default:
      return '主动结束复盘';
  }
}

function categoryPillClass(cat: ImprovementCategory): string {
  switch (cat) {
    case '语法':
      return 'bg-[var(--warn)]/12 text-[var(--warn)] border-[var(--warn)]/30';
    case '用词':
      return 'bg-[var(--amber)]/15 text-[var(--amber)] border-[var(--amber)]/30';
    case '发音语调':
      return 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30';
    case '语用礼貌':
    case '沟通策略':
      return 'bg-[var(--ok)]/12 text-[var(--ok)] border-[var(--ok)]/30';
    default:
      return 'bg-[var(--raised)] text-[var(--ink-soft)] border-[var(--line-strong)]';
  }
}

export function RoleplayReportView({
  scenario,
  summary,
  challengeWords,
  retryingAi,
  onSpeak,
  onRetryAiEvaluation,
  onRestart,
  onPickRandomScenario,
  onExitToScenarios,
  onExitToStudy
}: RoleplayReportViewProps) {
  const [dialogueFilter, setDialogueFilter] = useState<'all' | 'focus'>('all');

  const dimItems = [
    { label: '沟通清晰度', value: summary.dimensions.clarity },
    { label: '突发应对力', value: summary.dimensions.adaptability },
    { label: '表达地道度', value: summary.dimensions.naturalness },
    { label: '语法准确度', value: summary.dimensions.grammar ?? summary.dimensions.naturalness }
  ];

  const achievedGoalsCount = summary.goalsStatus.filter((g) => g.achieved).length;
  const totalTurns = summary.turnCount ?? summary.dialogueReview?.length ?? 0;
  const allDialogue = summary.dialogueReview ?? [];
  const filteredDialogue = useMemo(() => {
    if (dialogueFilter === 'all') return allDialogue;
    const focused = allDialogue.filter((t) => (t.score ?? 4) <= 4 || Boolean(t.betterWay));
    return focused.length > 0 ? focused : allDialogue;
  }, [allDialogue, dialogueFilter]);

  const improvements = summary.improvements ?? [];
  const strengths = summary.strengths ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExitToScenarios}
          className="min-h-[44px] text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          ← 换个场景
        </button>
        <span className="truncate text-xs text-[var(--muted)]">{scenario.title}</span>
      </div>

      {/* 1. Header & Overall Score */}
      <section className="space-y-5 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[var(--accent)]">实战详细复盘报告</span>
              <span className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--ink-soft)]">
                {endReasonBadgeLabel(summary.endReason)}
              </span>
            </div>
            <h2 className="mt-1.5 text-xl font-semibold text-[var(--ink)]">{scenario.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-soft)]">
              {summary.fluencyNote}
            </p>
          </div>
          <div className="shrink-0 rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-center">
            <div className="text-3xl font-semibold leading-none text-[var(--ink)] tabular-nums">
              {summary.overallScore}
            </div>
            <div className="mt-1 text-[11px] text-[var(--muted)]">实战总评</div>
          </div>
        </div>

        {/* Session Metrics Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
            耗时 {formatDuration(summary.durationSec)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 tabular-nums">
            <MessageSquareText className="h-3.5 w-3.5 text-[var(--muted)]" aria-hidden="true" />
            共 {totalTurns} 轮对话
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 tabular-nums">
            <Target className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            目标 {achievedGoalsCount}/{summary.goalsStatus.length}
          </span>
        </div>

        {/* Fallback Notice with Retry AI Analysis */}
        {summary.aiGenerated === false && (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-3.5 py-3 text-xs text-[var(--amber)]">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <div className="font-medium">当前为本地整理的上下文对照报告</div>
                <div className="opacity-90">
                  {summary.fallbackError || '暂未完成 AI 深度逐句精批，网络恢复后可点击重试。'}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={retryingAi}
              onClick={onRetryAiEvaluation}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--amber)]/40 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--amber)] hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${retryingAi ? 'animate-spin' : ''}`} />
              {retryingAi ? '分析中…' : '重试 AI 深度分析'}
            </button>
          </div>
        )}

        {/* 2. Four-Dimension Capability Bars */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {dimItems.map((d) => (
            <div key={d.label} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
              <div className="text-[11px] text-[var(--muted)]">{d.label}</div>
              <div className="mt-1 text-base font-semibold text-[var(--ink)] tabular-nums">
                {d.value} <span className="text-xs font-normal text-[var(--muted)]">/ 5</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${Math.round((d.value / 5) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* 3. Strengths */}
        {strengths.length > 0 && (
          <div className="rounded-xl border border-[var(--ok)]/25 bg-[var(--ok)]/[0.06] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ok)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              做得好的地方
            </div>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--ink)]">
              {strengths.map((s, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--ok)]" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 4. Categorized Improvements List */}
      {(improvements.length > 0 || summary.upgrades.length > 0) && (
        <section className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[var(--ink)]">重点可改进清单</h3>
          </div>

          <div className="space-y-3">
            {improvements.length > 0
              ? improvements.map((item, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${categoryPillClass(
                          item.category
                        )}`}
                      >
                        {item.category}
                      </span>
                      <span className="text-sm font-medium text-[var(--ink)]">{item.title}</span>
                    </div>

                    {item.original && (
                      <div className="text-xs leading-relaxed text-[var(--muted)]">
                        <span className="mr-1 font-medium text-[var(--ink-soft)]">你的原句：</span>
                        <span className="line-through">{item.original}</span>
                      </div>
                    )}

                    {item.issue && (
                      <div className="text-xs leading-relaxed text-[var(--ink-soft)]">
                        <span className="mr-1 font-medium text-[var(--ink)]">问题分析：</span>
                        {item.issue}
                      </div>
                    )}

                    {item.betterWay && (
                      <div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--ok)]/25 bg-[var(--surface)] px-3 py-2">
                        <div className="min-w-0 flex-1 text-sm font-medium leading-snug text-[var(--ink)]">
                          <span className="mr-1.5 text-[11px] font-normal text-[var(--ok)]">
                            推荐地道表达
                          </span>
                          <div className="mt-0.5 break-words">{item.betterWay}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSpeak(item.betterWay)}
                          aria-label="朗读推荐表达"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {item.tip && (
                      <div className="text-[11px] leading-relaxed text-[var(--muted)]">
                        迁移技巧：{item.tip}
                      </div>
                    )}
                  </div>
                ))
              : summary.upgrades.map((u, i) => (
                  <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
                    {u.original && (
                      <div className="text-xs text-[var(--muted)] line-through">{u.original}</div>
                    )}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--ink)]">{u.upgraded}</span>
                      <button
                        type="button"
                        onClick={() => onSpeak(u.upgraded)}
                        aria-label="朗读表达"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {u.reason && <div className="mt-1 text-xs text-[var(--ink-soft)]">{u.reason}</div>}
                  </div>
                ))}
          </div>
        </section>
      )}

      {/* 5. Full Contextual Dialogue Side-by-Side / Stacked Turn Comparison */}
      {allDialogue.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <MessageSquareText className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--ink)]">完整上下文逐轮对照</h3>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-[11px]">
              <button
                type="button"
                aria-pressed={dialogueFilter === 'all'}
                onClick={() => setDialogueFilter('all')}
                className={`min-h-[30px] rounded-md px-2.5 font-medium transition-colors ${
                  dialogueFilter === 'all'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                全部轮次 ({allDialogue.length})
              </button>
              <button
                type="button"
                aria-pressed={dialogueFilter === 'focus'}
                onClick={() => setDialogueFilter('focus')}
                className={`min-h-[30px] rounded-md px-2.5 font-medium transition-colors ${
                  dialogueFilter === 'focus'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                重点改进
              </button>
            </div>
          </div>

          <div className="space-y-3.5">
            {filteredDialogue.map((turn) => (
              <div
                key={turn.turnIndex}
                className="space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-soft)] tabular-nums">
                      第 {turn.turnIndex} 轮
                    </span>
                    {turn.isTwist && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--amber)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--amber)]">
                        <Zap className="h-3 w-3" />
                        突发状况
                      </span>
                    )}
                  </div>
                  {typeof turn.score === 'number' && (
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                        turn.score >= 4
                          ? 'bg-[var(--ok)]/12 text-[var(--ok)]'
                          : 'bg-[var(--amber)]/15 text-[var(--amber)]'
                      }`}
                    >
                      {turn.score} / 5
                    </span>
                  )}
                </div>

                {/* AI Prompt + Chinese Translation */}
                <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-[var(--muted)]">
                        对方（{scenario.aiRoleZh}）说
                      </div>
                      <p className="mt-1 break-words text-sm leading-relaxed text-[var(--ink)]">
                        {turn.aiSaid}
                      </p>
                      {turn.aiTranslation && (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)]">
                          {turn.aiTranslation}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSpeak(turn.aiSaid)}
                      aria-label={`朗读第${turn.turnIndex}轮对方台词`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Learner Reply + Contextual Critique + Better Way */}
                <div className="space-y-2 rounded-lg border border-[var(--accent)]/25 bg-[var(--accent-soft)]/35 p-3">
                  <div>
                    <div className="text-[11px] font-medium text-[var(--accent)]">你说</div>
                    <p className="mt-1 break-words text-sm font-medium leading-relaxed text-[var(--ink)]">
                      {turn.userSaid}
                    </p>
                    {turn.userTranslation && (
                      <p className="mt-0.5 text-xs text-[var(--ink-soft)]">
                        译文：{turn.userTranslation}
                      </p>
                    )}
                  </div>

                  {turn.critique && (
                    <div className="border-t border-[var(--line)]/70 pt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                      <span className="mr-1 font-medium text-[var(--ink)]">上下文点评：</span>
                      {turn.critique}
                    </div>
                  )}

                  {turn.pronunciationNote && (
                    <div className="text-xs leading-relaxed text-[var(--accent)]">
                      语音语调：{turn.pronunciationNote}
                    </div>
                  )}

                  {turn.betterWay && (
                    <div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
                      <div className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--ink)]">
                        <span className="mr-1 font-medium text-[var(--ok)]">更地道回复：</span>
                        <span className="break-words font-medium">{turn.betterWay}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSpeak(turn.betterWay!)}
                        aria-label={`朗读第${turn.turnIndex}轮推荐回复`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {summary.closingAiLine && (
              <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg)] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-[var(--muted)]">
                      对方（{scenario.aiRoleZh}）收尾道别
                    </div>
                    <p className="mt-1 break-words text-sm leading-relaxed text-[var(--ink)]">
                      {summary.closingAiLine.content}
                    </p>
                    {summary.closingAiLine.translation && (
                      <p className="mt-1 text-xs text-[var(--ink-soft)]">
                        {summary.closingAiLine.translation}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeak(summary.closingAiLine!.content)}
                    aria-label="朗读收尾道别"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 6. Goals Status, Twist Review, Takeaway Phrases & Next Tip */}
      <section className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
        {summary.goalsStatus.length > 0 && (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
            <div className="text-xs font-semibold text-[var(--ink)]">场景沟通目标达成</div>
            <ul className="mt-2.5 space-y-2.5">
              {summary.goalsStatus.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs">
                  <span
                    className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                      item.achieved
                        ? 'bg-[var(--ok)]/15 text-[var(--ok)]'
                        : 'border border-[var(--line-strong)] text-[var(--muted)]'
                    }`}
                  >
                    {item.achieved ? <Check className="h-3 w-3" /> : idx + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className={item.achieved ? 'font-medium text-[var(--ink)]' : 'text-[var(--muted)]'}>
                      {item.goal}
                    </div>
                    {item.evidence && (
                      <div className="text-[11px] text-[var(--ink-soft)]">{item.evidence}</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {summary.twistReview && (
          <div className="rounded-xl border border-[var(--amber)]/30 bg-[var(--amber)]/10 px-4 py-3 text-xs leading-relaxed text-[var(--ink)]">
            <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-[var(--amber)]">
              <Zap className="h-3.5 w-3.5" />
              突发状况应对点评：
            </span>
            {summary.twistReview}
          </div>
        )}

        {summary.takeawayPhrases.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--ink)]">本场景必带生存句（点击跟读）</div>
            {summary.takeawayPhrases.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="break-words text-xs font-medium text-[var(--ink)]">{p.en}</div>
                  {p.zh && <div className="mt-0.5 text-[11px] text-[var(--muted)]">{p.zh}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => onSpeak(p.en)}
                  aria-label="朗读生存句"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {challengeWords.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-3 text-xs">
            <span className="text-[var(--muted)]">顺带词汇命中：</span>
            {challengeWords.map((w) => {
              const hit = summary.usedWords.includes(w);
              return (
                <span
                  key={w}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    hit ? 'bg-[var(--ok)]/15 text-[var(--ok)]' : 'bg-[var(--surface)] text-[var(--muted)]'
                  }`}
                >
                  {hit ? '✓ ' : ''}
                  {w}
                </span>
              );
            })}
          </div>
        )}

        <div className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/35 px-4 py-3 text-xs leading-relaxed text-[var(--ink)]">
          <span className="mr-1 font-semibold text-[var(--accent)]">下次实战建议：</span>
          {summary.nextTip}
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" />
            再练一次
          </button>
          {onPickRandomScenario && (
            <button
              type="button"
              onClick={onPickRandomScenario}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-sm font-medium text-[var(--accent)] hover:opacity-90"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              随机下一场
            </button>
          )}
          <button
            type="button"
            onClick={onExitToScenarios}
            className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
          >
            切换其他场景
          </button>
          {onExitToStudy && (
            <button
              type="button"
              onClick={onExitToStudy}
              className="min-h-[44px] rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm text-[var(--ink-soft)] hover:bg-[var(--raised)]"
            >
              去背词
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
