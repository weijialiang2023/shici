import { ArrowRight, BookOpen, GraduationCap, Loader2 } from 'lucide-react';
import type { BookMeta, ExamModeDefinition, GradeLevel, StudyMode, UserSettings } from '../../types/vocab';
import { GRADE_OPTIONS } from '../../lib/gradeOrder';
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
  todayDone: number;
  loading: boolean;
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
  todayDone,
  loading,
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
  const activeGrade: GradeLevel = settings.gradeLevel ?? 'all';
  const isExpressionMode = activeExamMode.kind === 'expression';
  const progressPct = Math.min(100, Math.round((todayDone / Math.max(1, settings.dailyGoal)) * 100));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">
          今日背词
        </h1>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="快捷切换词书">
          {quickBooks.map((book) => {
            const active = book.id === activeBook.id;
            return (
              <button
                key={book.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSwitchBook(book.id)}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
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
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            换词书
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--ink)] sm:text-3xl">
            {activeBook.title}
          </h2>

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

        {/* Highlighted Primary Numbers: 待复习数 / 新词数 */}
        {loading ? (
          <div className="mt-6 flex items-center gap-2.5 text-sm text-[var(--ink-soft)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
            <span>正在加载词书…</span>
          </div>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3.5">
                <div className="text-xs text-[var(--muted)]">待复习</div>
                <div className="mt-1 text-2xl font-semibold text-[var(--ink)] tabular-nums sm:text-3xl">
                  {dueInQueue} <span className="text-xs font-normal text-[var(--muted)]">词</span>
                </div>
              </div>
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3.5">
                <div className="text-xs text-[var(--muted)]">今日新词</div>
                <div className="mt-1 text-2xl font-semibold text-[var(--accent)] tabular-nums sm:text-3xl">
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

            {/* Primary CTA + Compact Study Mode Toggle */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {totalQueue > 0 || savedSession ? (
                <>
                  <button
                    type="button"
                    onClick={() => onStartSession(false)}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-6 py-3 text-base font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] sm:flex-initial"
                  >
                    {savedSession
                      ? isExpressionMode
                        ? '继续背词组句型'
                        : `继续背词（第 ${savedSession.index + 1}/${savedSession.items.length} 词）`
                      : isExpressionMode
                        ? '开始背词组句型'
                        : '开始背词'}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div
                    role="group"
                    aria-label="背词方式"
                    className="inline-flex min-h-[48px] items-center rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] p-1 text-xs"
                  >
                    <button
                      type="button"
                      aria-pressed={studyMode === 'flashcard'}
                      onClick={() => onSwitchStudyMode('flashcard')}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 font-medium transition-colors ${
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
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 font-medium transition-colors ${
                        studyMode === 'qa'
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      渐进测练
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onLoadMoreNew}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-6 py-3 text-base font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
                >
                  追加一组新词
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Compact secondary filters & quick tools */}
            {examModes.length > 1 && (
              <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="常考题型分类">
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
            )}

            {totalQueue > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {totalQueue > 10 && (
                  <button
                    type="button"
                    onClick={() => onStartSession(true)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                  >
                    速刷 10 词
                  </button>
                )}
                {!isExpressionMode && (
                  <button
                    type="button"
                    onClick={onStartQuiz}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                  >
                    {activeBook.subject === 'wenyan' ? '专项语境测验' : '专项拼写测验'}
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {/* Quiet progress bar footer */}
        <div className="mt-6 border-t border-[var(--line)] pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--muted)]">今日已完成</span>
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
    </div>
  );
}
