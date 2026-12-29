import { useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, GraduationCap, RefreshCw, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import type { BookMeta, ExamModeDefinition, GradeLevel, StudyMode, UserSettings } from '../../types/vocab';
import { getGradeOption, GRADE_OPTIONS } from '../../lib/gradeOptions';
import type { SavedStudySession } from '../../lib/studySession';

interface TodayHomeProps {
  activeBook: BookMeta;
  quickBooks: BookMeta[];
  examModes: ExamModeDefinition[];
  activeExamMode: ExamModeDefinition;
  settings: UserSettings;
  studyMode: StudyMode;
  dueInQueue: number;
  newInQueue: number;
  totalQueue: number;
  deferredDueCount: number;
  newCountThrottled: boolean;
  daysSinceLastStudy?: number | null;
  todayDone: number;
  isNewUser?: boolean;
  loading: boolean;
  queueError?: string | null;
  onRetryQueue?: () => void;
  savedSession: SavedStudySession | null;
  onSwitchBook: (bookId: string) => void;
  onSwitchExamMode: (modeId: string) => void;
  onSwitchStudyMode: (mode: StudyMode) => void;
  onSwitchGrade: (grade: GradeLevel) => void;
  onOpenLibrary: () => void;
  onStartSession: (sprint?: boolean) => void;
  onLoadMoreNew: () => void;
  onStartQuiz: () => void;
}

export function TodayHome({
  activeBook,
  quickBooks,
  examModes,
  activeExamMode,
  settings,
  studyMode,
  dueInQueue,
  newInQueue,
  totalQueue,
  deferredDueCount,
  newCountThrottled,
  daysSinceLastStudy = null,
  todayDone,
  isNewUser = false,
  loading,
  queueError = null,
  onRetryQueue,
  savedSession,
  onSwitchBook,
  onSwitchExamMode,
  onSwitchStudyMode,
  onSwitchGrade,
  onOpenLibrary,
  onStartSession,
  onLoadMoreNew,
  onStartQuiz
}: TodayHomeProps) {
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => {
    try {
      return localStorage.getItem('shici.onboarding.dismissed.v1') === '1';
    } catch {
      return false;
    }
  });

  function dismissOnboarding() {
    setOnboardingDismissed(true);
    try {
      localStorage.setItem('shici.onboarding.dismissed.v1', '1');
    } catch {
      // ignore storage errors
    }
  }

  const activeGrade: GradeLevel = settings.gradeLevel ?? 'all';
  const activeGradeOption = getGradeOption(activeGrade);
  const isExpressionMode = activeExamMode.kind === 'expression';
  const progressPct = Math.min(100, Math.round((todayDone / Math.max(1, settings.dailyGoal)) * 100));
  const showWelcomeBack = !loading && typeof daysSinceLastStudy === 'number' && daysSinceLastStudy >= 2 && dueInQueue > 0;
  const hasActiveFilter = activeExamMode.id !== 'all';

  const primaryCtaLabel = savedSession
    ? isExpressionMode
      ? '继续背词组句型'
      : savedSession.sprintMode
        ? `继续速刷（第 ${savedSession.index + 1}/${savedSession.items.length} 词）`
        : `继续背词（第 ${savedSession.index + 1}/${savedSession.items.length} 词）`
    : isExpressionMode
      ? '开始背词组句型'
      : '开始背词';

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Single-Row Horizontally Scrollable Book Capsule Bar */}
      <div
        className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 no-scrollbar"
        role="group"
        aria-label="快捷切换词书"
      >
        {quickBooks.map((book) => {
          const active = book.id === activeBook.id;
          return (
            <button
              key={book.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSwitchBook(book.id)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
              }`}
            >
              {book.shortTitle}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenLibrary}
          className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          换词书
        </button>
      </div>

      {/* Main Study Card */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-7">
        {/* Book Title & Grade Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h1 className="font-serif-display text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-[28px]">
            {activeBook.title}
          </h1>

          {!isExpressionMode && (
            <label
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                activeGrade !== 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <select
                aria-label="所在年级"
                value={activeGrade}
                onChange={(e) => onSwitchGrade(e.target.value as GradeLevel)}
                className="min-h-[36px] cursor-pointer bg-transparent pr-1 text-xs font-medium text-inherit outline-none"
              >
                <option value="all">不限年级</option>
                <optgroup label="高中">
                  {GRADE_OPTIONS.filter((g) => g.group === 'senior').map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.shortLabel}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="初中">
                  {GRADE_OPTIONS.filter((g) => g.group === 'junior').map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.shortLabel}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          )}
        </div>

        {!isExpressionMode && activeGrade !== 'all' && (
          <p className="mt-1.5 text-xs text-[var(--accent)]">
            已开启「{activeGradeOption.shortLabel}」优先编排（本学期词与词书 1:1 穿插）
          </p>
        )}

        {/* Skeleton Loading State */}
        {loading ? (
          <div className="mt-5 space-y-4" aria-label="正在加载词书" role="status">
            <div className="grid grid-cols-2 gap-3">
              <div className="h-[82px] animate-pulse rounded-xl bg-[var(--raised)]" />
              <div className="h-[82px] animate-pulse rounded-xl bg-[var(--raised)]" />
            </div>
            <div className="h-[52px] animate-pulse rounded-xl bg-[var(--raised)]" />
            <p className="text-xs text-[var(--muted)]">正在准备今日词单…</p>
          </div>
        ) : queueError ? (
          <div
            role="alert"
            className="mt-5 space-y-3 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 p-4 text-center"
          >
            <p className="text-xs leading-relaxed text-[var(--warn)]">{queueError}</p>
            {onRetryQueue && (
              <button
                type="button"
                onClick={onRetryQueue}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                重试加载
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Multi-day Gap Welcome-Back Prompt (Freshman UX #4) */}
            {showWelcomeBack && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/70 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink)]">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span>
                  欢迎回来（距上次学习已过 {daysSinceLastStudy} 天）。可先点下方「题型筛选与专项练习 → 速刷 10 词」轻松找回手感。
                </span>
              </div>
            )}

            {/* Clean 2-Col Numbers: 待复习 / 今日新词 */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[var(--bg)] px-4 py-3.5">
                <div className="text-xs text-[var(--muted)]">待复习</div>
                <div className="mt-1 text-3xl font-semibold text-[var(--ink)] tabular-nums">
                  {dueInQueue} <span className="text-xs font-normal text-[var(--muted)]">词</span>
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg)] px-4 py-3.5">
                <div className="text-xs text-[var(--muted)]">今日新词</div>
                <div className="mt-1 text-3xl font-semibold text-[var(--accent)] tabular-nums">
                  {newInQueue} <span className="text-xs font-normal text-[var(--muted)]">词</span>
                </div>
              </div>
            </div>

            {(deferredDueCount > 0 || newCountThrottled) && (
              <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">
                {deferredDueCount > 0
                  ? `积压较多，已优先安排 ${dueInQueue} 词复习，其余顺延；已暂停新增新词优先巩固。`
                  : '今日待复习较多，已自动减少新词数量优先巩固记忆。'}
              </p>
            )}

            {/* Single Full-Width Primary CTA (52px height) */}
            <div className="mt-5 space-y-3">
              {totalQueue > 0 || savedSession ? (
                <>
                  <button
                    type="button"
                    onClick={() => onStartSession(false)}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-6 py-3 text-base font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
                  >
                    {primaryCtaLabel}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  {/* Quiet Study Mode Switcher */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-xs text-[var(--muted)]">背词方式</span>
                    <div
                      role="group"
                      aria-label="背词方式"
                      className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1 text-xs"
                    >
                      <button
                        type="button"
                        aria-pressed={studyMode === 'flashcard'}
                        onClick={() => onSwitchStudyMode('flashcard')}
                        className={`min-h-[38px] rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
                          studyMode === 'flashcard'
                            ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                            : 'text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        翻卡
                      </button>
                      <button
                        type="button"
                        aria-pressed={studyMode === 'qa'}
                        onClick={() => onSwitchStudyMode('qa')}
                        className={`min-h-[38px] rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
                          studyMode === 'qa'
                            ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                            : 'text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        多样测练
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3 rounded-xl bg-[var(--bg)] p-4 text-center">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-[var(--ok)]" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-medium text-[var(--ink)]">今日词单已清空</div>
                    <p className="mt-0.5 text-xs text-[var(--muted)]">休息一下，或再追加一组新词巩固手感</p>
                  </div>
                  <button
                    type="button"
                    onClick={onLoadMoreNew}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-6 py-3 text-base font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
                  >
                    追加一组新词
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {/* Collapsible 44px Disclosure: Exam Mode Filters & Quick Tools */}
            {(examModes.length > 1 || totalQueue > 0) && (
              <div className="mt-4 border-t border-[var(--line)] pt-3">
                <button
                  type="button"
                  aria-expanded={toolsExpanded}
                  onClick={() => setToolsExpanded((v) => !v)}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-1 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                    题型筛选与专项练习
                    {hasActiveFilter && (
                      <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] text-[var(--accent)]">
                        {activeExamMode.label}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${
                      toolsExpanded ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {toolsExpanded && (
                  <div className="animate-card-reveal mt-2 space-y-3 rounded-xl bg-[var(--bg)] p-3.5">
                    {examModes.length > 1 && (
                      <div>
                        <div className="mb-2 text-xs text-[var(--muted)]">常考题型优先</div>
                        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="常考题型分类">
                          {examModes.map((mode) => {
                            const active = mode.id === activeExamMode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => onSwitchExamMode(mode.id)}
                                className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs transition-colors ${
                                  active
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
                                }`}
                              >
                                {mode.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {totalQueue > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {totalQueue > 10 && (
                          <button
                            type="button"
                            onClick={() => onStartSession(true)}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                          >
                            速刷 10 词
                          </button>
                        )}
                        {!isExpressionMode && (
                          <button
                            type="button"
                            onClick={onStartQuiz}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                          >
                            {activeBook.subject === 'wenyan' ? '专项语境测验' : '专项英译中测验'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Quiet Progress Bar Footer */}
        <div className="mt-4 border-t border-[var(--line)] pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--muted)]">今日进度</span>
            <span className="font-medium text-[var(--ink)] tabular-nums">
              {todayDone} / {settings.dailyGoal} 词
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Non-blocking 3-step quick start guide for brand-new users (keeps main CTA above fold) */}
      {isNewUser && !savedSession && !onboardingDismissed && !loading && !queueError && (
        <section
          aria-label="新手 3 步快速开始"
          className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[var(--ink)]">新手 3 步开始</h2>
            <button
              type="button"
              onClick={dismissOnboarding}
              aria-label="跳过新手引导"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              跳过
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <ol className="mt-3 space-y-2.5 text-xs">
            <li className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent)]">
                1
              </span>
              <span className="text-[var(--ink-soft)]">选年级：</span>
              {(['g1a', 'g2a', 'g3a', 'j3a', 'all'] as GradeLevel[]).map((g) => {
                const label = g === 'all' ? '不限' : getGradeOption(g).shortLabel;
                const active = activeGrade === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSwitchGrade(g)}
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </li>
            <li className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent)]">
                2
              </span>
              <span className="text-[var(--ink-soft)]">选词书：</span>
              {quickBooks.map((b) => {
                const active = b.id === activeBook.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSwitchBook(b.id)}
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {b.shortTitle}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={onOpenLibrary}
                className="min-h-[36px] rounded-lg border border-dashed border-[var(--line-strong)] px-2.5 py-1 text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                更多词书
              </button>
            </li>
            <li className="flex items-center gap-2">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent)]">
                3
              </span>
              <span className="text-[var(--ink-soft)]">点击上方「开始背词」完成第 1 个词。</span>
            </li>
          </ol>
        </section>
      )}
    </div>
  );
}
