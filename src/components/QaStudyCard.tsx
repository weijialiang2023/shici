import { useState } from 'react';
import { ArrowRight, BookMarked, Check, Eye, EyeOff, Star, Volume2, X } from 'lucide-react';
import type { VocabWord } from '../types/vocab';
import { highlightWordInText } from '../lib/highlight';

interface QaStudyCardProps {
  word: VocabWord;
  isFavorite: boolean;
  isReview: boolean;
  bookLabel?: string;
  modeLabel?: string;
  options: string[];
  correctIndices: number[];
  selectedIndices: number[];
  multiSelect: boolean;
  answered: boolean;
  gaveUp: boolean;
  outcomeKind: 'perfect' | 'partial' | 'wrong' | null;
  verdictLabel: string | null;
  nextIntervalLabel: string | null;
  onToggleOption: (idx: number) => void;
  onSubmitMulti: () => void;
  onGiveUp: () => void;
  onNext: () => void;
  onSpeak: () => void;
  onToggleFavorite: () => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E'];

export function QaStudyCard({
  word,
  isFavorite,
  isReview,
  bookLabel,
  modeLabel,
  options,
  correctIndices,
  selectedIndices,
  multiSelect,
  answered,
  gaveUp,
  outcomeKind,
  verdictLabel,
  nextIntervalLabel,
  onToggleOption,
  onSubmitMulti,
  onGiveUp,
  onNext,
  onSpeak,
  onToggleFavorite
}: QaStudyCardProps) {
  const [showTranslation, setShowTranslation] = useState(false);
  const isWenyan = word.subject === 'wenyan';
  const isExpression = word.category === 'expression';
  const grammarTags = word.grammarTags && word.grammarTags.length > 0 ? word.grammarTags : [];

  const correctSet = new Set(correctIndices);
  const pickedSet = new Set(selectedIndices);
  const verdictTone =
    outcomeKind === 'perfect'
      ? 'text-[var(--ok)]'
      : outcomeKind === 'partial'
        ? 'text-[var(--amber)]'
        : 'text-[var(--warn)]';

  return (
    <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[var(--muted)]">
          {bookLabel || (isWenyan ? '文言实词' : '英语')}
          {modeLabel ? ` · ${modeLabel}` : ''} · {isReview ? '复习' : '新词'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSpeak}
            aria-label={isWenyan ? '朗读字词' : '朗读单词'}
            title="朗读 (R)"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--line)] text-[var(--ink-soft)] transition-[transform,background-color,color] duration-150 ease-out hover:bg-[var(--raised)] hover:text-[var(--ink)] active:scale-95"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? '取消收藏' : '收藏'}
            aria-pressed={isFavorite}
            title="收藏 (S)"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-95 ${
              isFavorite
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
            }`}
          >
            <Star className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Prompt Word / Quote */}
      <div className="py-6 sm:py-8">
        <h2
          className={`font-serif-display text-balance break-words font-semibold tracking-tight text-[var(--ink)] ${
            isExpression
              ? 'text-2xl leading-snug sm:text-3xl'
              : isWenyan
                ? 'text-5xl sm:text-6xl'
                : 'text-4xl leading-[1.15] sm:text-5xl'
          }`}
        >
          {word.word}
        </h2>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {word.ipa && <span className="font-mono text-sm text-[var(--ink-soft)]">{word.ipa}</span>}
          {word.pos && (
            <span className="rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-xs text-[var(--ink-soft)]">
              {word.pos}
            </span>
          )}
          {isWenyan &&
            grammarTags
              .filter((tag) => tag !== word.pos)
              .map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-xs text-[var(--ink-soft)]"
              >
                {tag}
              </span>
            ))}
        </div>
      </div>

      {/* Single or Multi-Select Meaning Options */}
      <div className="border-t border-[var(--line)] pt-5">
        {multiSelect && (
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent)]">
              多选
            </span>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2" role="group" aria-label="词义选项">
          {options.map((opt, idx) => {
            const isTarget = correctSet.has(idx);
            const isPicked = pickedSet.has(idx);
            const isHit = answered && isTarget && isPicked;
            const isMissed = answered && isTarget && !isPicked;
            const isWrongPick = answered && !isTarget && isPicked;
            const isMissedPartial = isMissed && multiSelect && !gaveUp;

            let stateClass =
              'border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--raised)]';
            if (!answered && multiSelect && isPicked) {
              stateClass = 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]';
            } else if (answered) {
              if (isHit || (isMissed && !isMissedPartial)) {
                stateClass = 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ink)]';
              } else if (isMissedPartial) {
                stateClass = 'border-[var(--amber)] bg-[var(--amber)]/10 text-[var(--ink)]';
              } else if (isWrongPick) {
                stateClass = 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--ink)]';
              } else {
                stateClass = 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] opacity-45';
              }
            }

            let badgeClass = 'border-[var(--line-strong)] bg-[var(--raised)] text-[var(--ink-soft)]';
            if (!answered && multiSelect && isPicked) {
              badgeClass = 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]';
            } else if (answered) {
              if (isHit || (isMissed && !isMissedPartial)) {
                badgeClass = 'border-[var(--ok)] bg-[var(--ok)]/15 text-[var(--ok)]';
              } else if (isMissedPartial) {
                badgeClass = 'border-[var(--amber)] bg-[var(--amber)]/15 text-[var(--amber)]';
              } else if (isWrongPick) {
                badgeClass = 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]';
              }
            }

            const spanFull = options.length === 5 && idx === 4 ? 'sm:col-span-2' : '';

            return (
              <button
                key={`${idx}-${opt}`}
                type="button"
                disabled={answered}
                aria-pressed={!answered && multiSelect ? isPicked : undefined}
                onClick={() => onToggleOption(idx)}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-[transform,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.985] disabled:cursor-default disabled:active:scale-100 ${spanFull} ${stateClass}`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-medium ${badgeClass}`}
                  >
                    {OPTION_KEYS[idx] ?? idx + 1}
                  </span>
                  <span className="break-words text-sm font-medium leading-snug sm:text-[15px]">{opt}</span>
                </div>

                {answered && (isHit || (isMissed && !isMissedPartial)) && (
                  <Check className="h-4 w-4 shrink-0 text-[var(--ok)]" aria-hidden="true" />
                )}
                {isMissedPartial && (
                  <span className="shrink-0 text-xs font-medium text-[var(--amber)]">漏选</span>
                )}
                {isWrongPick && <X className="h-4 w-4 shrink-0 text-[var(--warn)]" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {/* Action row before answering vs Feedback after answering */}
        {!answered ? (
          multiSelect ? (
            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onGiveUp}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
              >
                不认识，看答案
              </button>
              <button
                type="button"
                disabled={selectedIndices.length === 0}
                onClick={onSubmitMulti}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40"
              >
                确认答案
              </button>
            </div>
          ) : (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={onGiveUp}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
              >
                不认识，看答案
              </button>
            </div>
          )
        ) : (
          <div className="animate-card-reveal mt-5 space-y-4 border-t border-[var(--line)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`font-medium ${verdictTone}`}>
                  {verdictLabel ?? '已记录'}
                </span>
                {nextIntervalLabel && (
                  <span className="text-xs text-[var(--muted)]">· {nextIntervalLabel}</span>
                )}
              </div>

              <button
                type="button"
                onClick={onNext}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
              >
                下一题
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Full meanings when polysemous */}
            {word.meanings.length > 1 && (
              <div>
                <div className="text-xs font-medium text-[var(--muted)]">完整释义</div>
                <p className="mt-1 text-sm leading-relaxed text-[var(--ink)]">{word.meanings.join('；')}</p>
              </div>
            )}

            {/* Context example reinforcement */}
            {word.example && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                    {isWenyan && <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />}
                    {isExpression
                      ? isWenyan
                        ? '写作示范'
                        : '写作例句'
                      : isWenyan
                        ? '课内书证'
                        : '语境例句'}
                    {isWenyan && word.collocations.length > 0 && (
                      <span className="text-[var(--ink-soft)]">· {word.collocations.join(' / ')}</span>
                    )}
                  </span>
                  {word.translation && (
                    <button
                      type="button"
                      onClick={() => setShowTranslation((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                    >
                      {showTranslation ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showTranslation ? '隐藏译文' : '显示译文'}
                    </button>
                  )}
                </div>
                <p
                  className={`mt-2 leading-relaxed text-[var(--ink)] ${
                    isWenyan ? 'font-serif-display text-base' : 'text-[15px]'
                  }`}
                >
                  {isExpression && isWenyan ? word.example : highlightWordInText(word.example, word.word)}
                </p>
                {word.translation && showTranslation && (
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-soft)]">{word.translation}</p>
                )}
              </div>
            )}

            {word.tip && (
              <div className="rounded-xl border border-[var(--line)] px-4 py-3 text-sm leading-relaxed text-[var(--ink-soft)]">
                <span className="mr-1.5 font-medium text-[var(--ink)]">
                  {isExpression ? (isWenyan ? '适用立意：' : '写作升级：') : '提示：'}
                </span>
                {isExpression && isWenyan ? word.tip.replace(/^适用立意[：:]\s*/, '') : word.tip}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
