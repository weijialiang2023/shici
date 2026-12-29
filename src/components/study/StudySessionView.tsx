import { CheckCircle2, Mic, RotateCcw, Undo2 } from 'lucide-react';
import type {
  BookMeta,
  ReviewRating,
  StudyMode,
  VocabWord
} from '../../types/vocab';
import type { QueueItem } from '../../pages/TodayPage';
import type { AdaptivePromptType, KeyWordReason } from '../../lib/studyProgression';
import type { QaQuestion } from '../../lib/qaStudy';
import type { QaDistractorInput } from '../../lib/qaStudy';
import { EnglishCard } from '../EnglishCard';
import { WenyanCard } from '../WenyanCard';
import { QaStudyCard } from '../QaStudyCard';
import { AdaptiveRecallCard } from '../AdaptiveRecallCard';
import { isWordWenyanQuizEligible } from '../../lib/wenyanReview';

const RATING_META: { grade: ReviewRating; label: string; key: string; stripe: string; tone: string }[] = [
  { grade: 1, label: '不认识', key: '1', stripe: 'bg-[var(--warn)]', tone: 'hover:border-[var(--warn)]' },
  { grade: 2, label: '模糊', key: '2', stripe: 'bg-[var(--amber)]', tone: 'hover:border-[var(--amber)]' },
  { grade: 3, label: '认识', key: '3', stripe: 'bg-[var(--accent)]', tone: 'hover:border-[var(--accent)]' },
  { grade: 4, label: '很熟', key: '4', stripe: 'bg-[var(--ok)]', tone: 'hover:border-[var(--ok)]' }
];

interface StudySessionViewProps {
  activeBook: BookMeta;
  modeSuffix: string;
  sprintMode: boolean;
  sessionDone: boolean;
  sessionQueue: QueueItem[];
  index: number;
  studyMode: StudyMode;
  revealed: boolean;
  intervals: Record<ReviewRating, string> | null;
  favoriteIds: Set<string>;
  canUndo: boolean;
  completedCount: number;
  sessionMistakes: VocabWord[];
  // Adaptive / QA state
  adaptivePromptType: AdaptivePromptType;
  isKeyWord?: boolean;
  keyWordReason?: KeyWordReason;
  targetSenseIndex: number;
  qaQuestion: QaQuestion | null;
  qaPool: QaDistractorInput[];
  qaSelectedIndices: number[];
  qaAnswered: boolean;
  qaGaveUp: boolean;
  qaOutcomeKind: 'perfect' | 'partial' | 'wrong' | null;
  qaVerdict: string | null;
  qaNextInterval: string | null;
  cardModeLabel?: string;
  // Handlers
  onExit: () => void;
  onUndo: () => void;
  onReveal: () => void;
  onGrade: (grade: ReviewRating) => void;
  onSpeak: (text: string, rateOverride?: number) => void;
  onToggleFavorite: (wordId: string) => void;
  onQaToggleOption: (idx: number) => void;
  onQaSubmitMulti: () => void;
  onQaGiveUp: () => void;
  onAdaptiveComplete: (passed: boolean, ratingOverride?: ReviewRating) => void;
  onOverrideAdaptivePass?: () => void;
  onNext: () => void;
  onRestartNextSet: () => void;
  onPracticeMistakes: () => void;
  onOpenRoleplay?: () => void;
}

export function StudySessionView({
  activeBook,
  modeSuffix,
  sprintMode,
  sessionDone,
  sessionQueue,
  index,
  studyMode,
  revealed,
  intervals,
  favoriteIds,
  canUndo,
  completedCount,
  sessionMistakes,
  adaptivePromptType,
  isKeyWord = false,
  keyWordReason,
  targetSenseIndex,
  qaQuestion,
  qaPool,
  qaSelectedIndices,
  qaAnswered,
  qaGaveUp,
  qaOutcomeKind,
  qaVerdict,
  qaNextInterval,
  cardModeLabel,
  onExit,
  onUndo,
  onReveal,
  onGrade,
  onSpeak,
  onToggleFavorite,
  onQaToggleOption,
  onQaSubmitMulti,
  onQaGiveUp,
  onAdaptiveComplete,
  onOverrideAdaptivePass,
  onNext,
  onRestartNextSet,
  onPracticeMistakes,
  onOpenRoleplay
}: StudySessionViewProps) {
  const currentItem = !sessionDone ? sessionQueue[index] ?? null : null;

  if (sessionDone) {
    const uniqueWordsCount = new Set(sessionQueue.map((q) => q.word.id)).size || completedCount;
    const mistakeCount = sessionMistakes.length;
    const firstPassCount = Math.max(0, uniqueWordsCount - mistakeCount);

    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-8">
          <div className="text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--ok)]" aria-hidden="true" />
            <h2 className="mt-2.5 text-xl font-semibold text-[var(--ink)]">本轮完成</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {mistakeCount > 0 ? '趁热打铁再巩固一遍错词效果最好' : '本轮词汇全部一次过关'}
            </p>
          </div>

          {/* 3-Column Equal Summary Stats */}
          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-[var(--bg)] px-3 py-3 text-center">
              <div className="text-2xl font-semibold text-[var(--ink)] tabular-nums">{uniqueWordsCount}</div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">本轮词数</div>
            </div>
            <div className="rounded-xl bg-[var(--bg)] px-3 py-3 text-center">
              <div className="text-2xl font-semibold text-[var(--ok)] tabular-nums">{firstPassCount}</div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">一次记住</div>
            </div>
            <div className="rounded-xl bg-[var(--bg)] px-3 py-3 text-center">
              <div className={`text-2xl font-semibold tabular-nums ${mistakeCount > 0 ? 'text-[var(--warn)]' : 'text-[var(--ink)]'}`}>
                {mistakeCount}
              </div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">需巩固</div>
            </div>
          </div>

          {mistakeCount > 0 ? (
            <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              <div className="text-xs font-medium text-[var(--muted)]">本轮错词清单</div>
              <ul className="mt-2 divide-y divide-[var(--line)]">
                {sessionMistakes.map((w) => (
                  <li key={w.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                    <span className="font-serif-display font-semibold text-[var(--ink)]">{w.word}</span>
                    <span className="truncate text-xs text-[var(--ink-soft)]">
                      {w.coreMeanings[0] || w.meanings[0] || ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="mt-5 rounded-xl bg-[var(--ok)]/10 px-4 py-3 text-center text-xs font-medium text-[var(--ok)]">
              全部过关，本轮零错词
            </div>
          )}

          {/* Single Full-Width Primary CTA + Symmetric Secondary Row */}
          <div className="mt-6 space-y-2.5">
            {mistakeCount > 0 ? (
              <>
                <button
                  type="button"
                  onClick={onPracticeMistakes}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-3 text-base font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  再练错词（{mistakeCount} 词）
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onRestartNextSet}
                    className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-4 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                  >
                    再学一组
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-4 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                  >
                    返回首页
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onRestartNextSet}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-3 text-base font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
                >
                  再学一组
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] px-4 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                >
                  返回首页
                </button>
              </>
            )}
          </div>

          {activeBook.subject === 'english' && onOpenRoleplay && (
            <div className="mt-5 border-t border-[var(--line)] pt-4 text-center">
              <button
                type="button"
                onClick={onOpenRoleplay}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-medium text-[var(--accent)] hover:underline"
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                用刚背的词练一段情景对话（可选）
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!currentItem) return null;

  const pct = Math.round((index / Math.max(1, sessionQueue.length)) * 100);
  const canUseQaForCurrent =
    studyMode === 'qa' &&
    (currentItem.word.subject !== 'wenyan' || isWordWenyanQuizEligible(currentItem.word));
  const useFlashcardDock = studyMode === 'flashcard' || !canUseQaForCurrent;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-28 md:pb-6">
      {/* Study Header with 44px+ hit targets & Undo button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[44px] items-center rounded-xl px-2 text-sm text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            ← 返回
          </button>
          {canUndo && (
            <button
              type="button"
              onClick={onUndo}
              title="撤销上一次评分 (Z)"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              撤销
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
          <span>
            {activeBook.shortTitle}
            {modeSuffix}
            {sprintMode ? ' · 速刷' : ''}
          </span>
          <span>
            <strong className="text-[var(--ink)]">{index + 1}</strong> / {sessionQueue.length}
          </span>
        </div>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--line)]">
        <div className="h-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>

      {/* Main Card Area */}
      {canUseQaForCurrent ? (
        adaptivePromptType === 'en-meaning' && qaQuestion ? (
          <QaStudyCard
            key={`qa-${index}-${currentItem.word.id}`}
            word={currentItem.word}
            isFavorite={favoriteIds.has(currentItem.word.id)}
            isReview={currentItem.kind === 'review'}
            bookLabel={activeBook.shortTitle}
            modeLabel={cardModeLabel}
            options={qaQuestion.options}
            correctIndices={qaQuestion.correctIndices}
            selectedIndices={qaSelectedIndices}
            multiSelect={qaQuestion.multiSelect}
            answered={qaAnswered}
            gaveUp={qaGaveUp}
            outcomeKind={qaOutcomeKind}
            verdictLabel={qaVerdict}
            nextIntervalLabel={qaNextInterval}
            onToggleOption={onQaToggleOption}
            onSubmitMulti={onQaSubmitMulti}
            onGiveUp={onQaGiveUp}
            onNext={onNext}
            onSpeak={() => onSpeak(currentItem.word.word)}
            onToggleFavorite={() => onToggleFavorite(currentItem.word.id)}
          />
        ) : (
          <AdaptiveRecallCard
            key={`adp-${index}-${currentItem.word.id}-${targetSenseIndex}-${adaptivePromptType}`}
            word={currentItem.word}
            promptType={
              adaptivePromptType === 'en-meaning' ? 'en-translate' : adaptivePromptType
            }
            keyWordReason={keyWordReason}
            targetSenseIndex={targetSenseIndex}
            pool={qaPool}
            isFavorite={favoriteIds.has(currentItem.word.id)}
            isReview={currentItem.kind === 'review'}
            bookLabel={activeBook.shortTitle}
            modeLabel={cardModeLabel}
            answered={qaAnswered}
            passed={qaOutcomeKind !== 'wrong'}
            nextIntervalLabel={qaNextInterval}
            onComplete={onAdaptiveComplete}
            onOverridePass={onOverrideAdaptivePass}
            onNext={onNext}
            onSpeak={(rateOverride) => onSpeak(currentItem.word.word, rateOverride)}
            onToggleFavorite={() => onToggleFavorite(currentItem.word.id)}
          />
        )
      ) : currentItem.word.subject === 'english' ? (
        <EnglishCard
          word={currentItem.word}
          revealed={revealed}
          isFavorite={favoriteIds.has(currentItem.word.id)}
          isReview={currentItem.kind === 'review'}
          bookLabel={activeBook.shortTitle}
          modeLabel={cardModeLabel}
          isKeyWord={isKeyWord}
          keyWordReason={keyWordReason}
          targetSenseIndex={targetSenseIndex}
          hideInlineReveal
          onReveal={onReveal}
          onSpeak={() => onSpeak(currentItem.word.word)}
          onToggleFavorite={() => onToggleFavorite(currentItem.word.id)}
        />
      ) : (
        <WenyanCard
          word={currentItem.word}
          revealed={revealed}
          isFavorite={favoriteIds.has(currentItem.word.id)}
          isReview={currentItem.kind === 'review'}
          bookLabel={activeBook.shortTitle}
          modeLabel={cardModeLabel}
          targetSenseIndex={targetSenseIndex}
          hideInlineReveal
          onReveal={onReveal}
          onSpeak={() => onSpeak(currentItem.word.word)}
          onToggleFavorite={() => onToggleFavorite(currentItem.word.id)}
        />
      )}

      {/* Thumb-Zone Fixed Action Dock on Mobile (Flashcard Mode or Unreviewed Wenyan Browse Fallback) */}
      {useFlashcardDock && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--surface)]/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
          <div className="mx-auto max-w-3xl">
            {!revealed ? (
              <button
                type="button"
                onClick={onReveal}
                aria-keyshortcuts="Space"
                className="min-h-[52px] w-full rounded-xl bg-[var(--cta-bg)] px-5 py-3 text-base font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] md:hidden"
              >
                显示释义
              </button>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
                {RATING_META.map((item) => (
                  <button
                    key={item.grade}
                    type="button"
                    onClick={() => onGrade(item.grade)}
                    className={`relative flex min-h-[58px] flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 py-2.5 text-center transition-[transform,border-color,background-color] duration-150 ease-out hover:bg-[var(--raised)] active:scale-[0.97] ${item.tone}`}
                  >
                    <span className={`absolute inset-x-3 top-0 h-[2.5px] rounded-b-full ${item.stripe}`} aria-hidden="true" />
                    <span className="text-sm font-medium text-[var(--ink)]">{item.label}</span>
                    {intervals && (
                      <span className="mt-0.5 text-xs text-[var(--muted)] tabular-nums">
                        {intervals[item.grade]}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
