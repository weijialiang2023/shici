import { useEffect, useState } from 'react';
import { BookMarked, ChevronDown, ChevronUp, Eye, EyeOff, Flag, Star, Volume2 } from 'lucide-react';
import type { VocabWord, WenyanEtymologyEntry } from '../types/vocab';
import { highlightWordInText } from '../lib/highlight';
import { getWenyanEtymology } from '../lib/etymology';
import { getSenseReviewStatus, getWordReviewStatus } from '../lib/wenyanReview';
import { WenyanEtymologyGraph } from './WenyanEtymologyGraph';
import { WordFeedbackModal } from './WordFeedbackModal';

interface WenyanCardProps {
  word: VocabWord;
  revealed: boolean;
  isFavorite: boolean;
  isReview: boolean;
  bookLabel?: string;
  modeLabel?: string;
  targetSenseIndex?: number;
  hideInlineReveal?: boolean;
  onReveal: () => void;
  onSpeak: () => void;
  onToggleFavorite: () => void;
}

const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

export function WenyanCard({
  word,
  revealed,
  isFavorite,
  isReview,
  bookLabel,
  modeLabel,
  targetSenseIndex = 0,
  hideInlineReveal = false,
  onReveal,
  onSpeak,
  onToggleFavorite
}: WenyanCardProps) {
  const [showTranslation, setShowTranslation] = useState(false);
  const [showModernMeanings, setShowModernMeanings] = useState(false);
  const [etymology, setEtymology] = useState<WenyanEtymologyEntry | null>(null);
  const [showEtymology, setShowEtymology] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const grammarTags = word.grammarTags && word.grammarTags.length > 0 ? word.grammarTags : [];
  const isExpression = word.category === 'expression';
  const wordStatus = isExpression ? 'machine_reviewed' : getWordReviewStatus(word);
  const distinctModernMeanings = (word.modernMeanings ?? []).filter(
    (m) => !word.meanings.includes(m)
  );

  useEffect(() => {
    setShowTranslation(false);
    setShowModernMeanings(false);
    setShowEtymology(false);
    setEtymology(null);
  }, [word.id]);

  useEffect(() => {
    if (!revealed) return;
    let cancelled = false;
    void getWenyanEtymology(word.word).then((entry) => {
      if (!cancelled) setEtymology(entry);
    });
    return () => {
      cancelled = true;
    };
  }, [revealed, word.word]);

  useEffect(() => {
    if (!revealed || !etymology) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setShowEtymology((v) => !v);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [etymology, revealed]);

  return (
    <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[var(--muted)]">
            {bookLabel || '文言实词'}
            {modeLabel ? ` · ${modeLabel}` : ''} · {isReview ? '复习' : '新词'}
          </span>
          {wordStatus === 'unreviewed' && (
            <span className="rounded-md border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-1.5 py-0.5 text-[11px] font-medium text-[var(--amber)]">
              待审核 · 仅浏览
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSpeak}
            aria-label="朗读字词"
            title="朗读 (R)"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--line)] text-[var(--ink-soft)] transition-[transform,background-color,color] duration-150 ease-out hover:bg-[var(--raised)] hover:text-[var(--ink)] active:scale-95"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? '取消收藏' : '收藏'}
            aria-pressed={isFavorite}
            title="收藏 (S)"
            className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-95 ${
              isFavorite
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
            }`}
          >
            <Star className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Classical Character Hero */}
      <div className={`transition-[padding] duration-150 ease-out ${revealed ? 'py-4' : 'py-10 sm:py-12'}`}>
        <div className="flex flex-wrap items-baseline gap-4">
          <h2
            className={`font-serif-display text-balance break-words font-semibold text-[var(--ink)] ${
              isExpression ? 'text-2xl leading-relaxed sm:text-3xl' : 'text-[56px] leading-none sm:text-6xl'
            }`}
          >
            {word.word}
          </h2>
          {word.ipa && (
            <span className="font-mono text-base text-[var(--ink-soft)]">{word.ipa}</span>
          )}
        </div>

        {grammarTags.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {grammarTags.map((tag) => {
              const isHighlight = tag === '通假字' || tag === '词类活用' || tag === '古今异义' || tag === '偏义复词';
              return (
                <span
                  key={tag}
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                    isHighlight
                      ? 'border-[var(--amber)]/40 bg-[var(--amber)]/10 text-[var(--amber)]'
                      : 'border-[var(--line)] bg-[var(--raised)] text-[var(--ink-soft)]'
                  }`}
                >
                  {tag}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {!revealed ? (
        <div className={hideInlineReveal ? 'hidden border-t border-[var(--line)] pt-5 md:block' : 'border-t border-[var(--line)] pt-5'}>
          <button
            type="button"
            onClick={onReveal}
            aria-keyshortcuts="Space"
            className="min-h-[44px] w-full rounded-xl bg-[var(--cta-bg)] px-5 py-3 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] sm:w-auto"
          >
            显示释义
          </button>
        </div>
      ) : (
        <div className="animate-card-reveal space-y-5 border-t border-[var(--line)] pt-5">
          {/* Numbered multi-sense list */}
          <div>
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
              <span>{isExpression ? '名句释义' : '一词多义'}</span>
              {!isExpression && word.meanings.length >= 2 && (
                <span className="rounded bg-[var(--raised)] px-1.5 py-0.5 text-[11px] text-[var(--ink-soft)]">
                  本轮主攻义项 {CIRCLED_NUMS[targetSenseIndex] ?? targetSenseIndex + 1}
                </span>
              )}
            </div>
            <ol className="mt-2 space-y-2.5">
              {word.meanings.map((meaning, idx) => {
                const senseEx = !isExpression ? word.senseExamples?.[idx] : undefined;
                const senseStatus = senseEx ? getSenseReviewStatus(senseEx) : wordStatus;
                const hasVerifiedExample = Boolean(
                  senseEx?.example &&
                    senseEx.source !== '待人工核对' &&
                    (senseStatus === 'machine_reviewed' || senseStatus === 'human_verified')
                );
                const isTargetSense = !isExpression && word.meanings.length >= 2 && idx === targetSenseIndex;
                const displaySource = senseEx?.source || senseEx?.sourceTitle || '';
                return (
                  <li
                    key={idx}
                    className={`space-y-1 rounded-xl px-2.5 py-1.5 text-[15px] leading-relaxed text-[var(--ink)] ${
                      isTargetSense ? 'bg-[var(--accent-soft)]/70' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {!isExpression && (
                        <span className="shrink-0 text-xs font-medium text-[var(--accent)]">
                          {CIRCLED_NUMS[idx] ?? `${idx + 1}.`}
                        </span>
                      )}
                      <span>{meaning}</span>
                      {!isExpression && senseStatus === 'unreviewed' && (
                        <span className="rounded border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--amber)]">
                          待审核
                        </span>
                      )}
                    </div>
                    {hasVerifiedExample && senseEx && (
                      <div className="space-y-0.5 pl-5 text-xs leading-relaxed text-[var(--ink-soft)]">
                        <p>
                          <span className="font-serif-display text-[13px] text-[var(--ink)]">
                            {highlightWordInText(senseEx.example, word.word)}
                          </span>
                          {displaySource && (
                            <span className="ml-1.5 text-[var(--muted)]">{displaySource}</span>
                          )}
                        </p>
                        {senseEx.translation && (
                          <p className="text-xs text-[var(--muted)]">{senseEx.translation}</p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Classical citation & source */}
          {word.example && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                  <BookMarked className="h-3.5 w-3.5" />
                  {isExpression ? '写作示范' : '课内书证'}
                  {word.collocations.length > 0 && (
                    <span className="text-[var(--ink-soft)]">· {word.collocations.join(' / ')}</span>
                  )}
                </span>
                {word.translation && (
                  <button
                    type="button"
                    onClick={() => setShowTranslation((v) => !v)}
                    className="-my-2 inline-flex min-h-[44px] items-center gap-1 px-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  >
                    {showTranslation ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showTranslation ? '隐藏说明' : '显示说明'}
                  </button>
                )}
              </div>
              <p className="font-serif-display mt-2.5 text-base leading-relaxed text-[var(--ink)]">
                {isExpression ? word.example : highlightWordInText(word.example, word.word)}
              </p>
              {word.translation && showTranslation && (
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                  {word.translation}
                </p>
              )}
            </div>
          )}

          {/* Etymology & semantic extension tree (strictly only when curated entry exists) */}
          {etymology && (
            <WenyanEtymologyGraph
              entry={etymology}
              expanded={showEtymology}
              onToggle={() => setShowEtymology((v) => !v)}
            />
          )}

          {/* Exam distinction / grammar tip */}
          {word.tip && (
            <div className="rounded-xl border border-[var(--line)] px-4 py-3 text-sm leading-relaxed text-[var(--ink-soft)]">
              <span className="mr-1.5 font-medium text-[var(--ink)]">
                {isExpression ? '适用立意：' : '辨析：'}
              </span>
              {isExpression ? word.tip.replace(/^适用立意[：:]\s*/, '') : word.tip}
            </div>
          )}

          {/* Separated modern Chinese senses (excluded from Wenyan quizzes) */}
          {distinctModernMeanings.length > 0 && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-2.5">
              <button
                type="button"
                onClick={() => setShowModernMeanings((v) => !v)}
                className="flex min-h-[36px] w-full items-center justify-between text-left text-xs text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <span>现代常用义（{distinctModernMeanings.length} 项，非文言考点）</span>
                {showModernMeanings ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
              {showModernMeanings && (
                <ul className="mt-1.5 space-y-1 border-t border-[var(--line)] pt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                  {distinctModernMeanings.map((m, i) => (
                    <li key={i}>· {m}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-[var(--muted)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              <Flag className="h-3 w-3" aria-hidden="true" />
              <span>纠错</span>
            </button>
          </div>
        </div>
      )}

      <WordFeedbackModal
        open={feedbackOpen}
        wordId={word.id}
        wordText={word.word}
        bookId={bookLabel || ''}
        subject="wenyan"
        onClose={() => setFeedbackOpen(false)}
      />
    </article>
  );
}
