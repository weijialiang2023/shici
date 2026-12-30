import { useEffect, useState } from 'react';
import { ChevronDown, Eye, EyeOff, Flag, Star, Volume2 } from 'lucide-react';
import type { SecondaryMeaningEntry, VocabWord } from '../types/vocab';
import { highlightWordInText } from '../lib/highlight';
import { getSecondaryMeaning } from '../lib/secondaryMeanings';
import { EnglishWordMedia } from './EnglishWordMedia';
import { WordFeedbackModal } from './WordFeedbackModal';

interface EnglishCardProps {
  word: VocabWord;
  revealed: boolean;
  isFavorite: boolean;
  isReview: boolean;
  bookLabel?: string;
  modeLabel?: string;
  isKeyWord?: boolean;
  keyWordReason?: string;
  targetSenseIndex?: number;
  hideInlineReveal?: boolean;
  onReveal: () => void;
  onSpeak: () => void;
  onToggleFavorite: () => void;
}

export function EnglishCard({
  word,
  revealed,
  isFavorite,
  isReview,
  bookLabel,
  modeLabel,
  isKeyWord = false,
  keyWordReason,
  targetSenseIndex = 0,
  hideInlineReveal = false,
  onReveal,
  onSpeak,
  onToggleFavorite
}: EnglishCardProps) {
  const [showTranslation, setShowTranslation] = useState(false);
  const [showExtended, setShowExtended] = useState(false);
  const [showObscure, setShowObscure] = useState(false);
  const [showCollocations, setShowCollocations] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [secondaryEntry, setSecondaryEntry] = useState<SecondaryMeaningEntry | null>(null);
  const isExpression = word.category === 'expression';
  const obscureMeanings = word.obscureMeanings ?? [];

  useEffect(() => {
    setShowTranslation(false);
    setShowExtended(false);
    setShowObscure(false);
    setShowCollocations(false);
    setSecondaryEntry(null);
  }, [word.id]);

  useEffect(() => {
    if (!revealed) return;
    let cancelled = false;
    void getSecondaryMeaning(word.word).then((entry) => {
      if (!cancelled) setSecondaryEntry(entry);
    });
    return () => {
      cancelled = true;
    };
  }, [revealed, word.word]);

  const primaryMeanings = word.coreMeanings.length > 0 ? word.coreMeanings : word.meanings.slice(0, 2);
  const extraMeanings = word.extendedMeanings.length > 0
    ? word.extendedMeanings
    : word.meanings.slice(primaryMeanings.length);

  return (
    <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--muted)]">
            {bookLabel || '英语'}
            {modeLabel ? ` · ${modeLabel}` : ''} · {isReview ? '复习' : '新词'}
          </span>
          {isKeyWord && (
            <span className="rounded-md border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-1.5 py-0.5 text-[11px] font-medium text-[var(--amber)]">
              {keyWordReason ? `重点 · ${keyWordReason}` : '重点 · 英译中'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSpeak}
            aria-label="朗读单词"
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

      {/* Word Hero */}
      <div className={`transition-[padding] duration-150 ease-out ${revealed ? 'py-4' : 'py-12 sm:py-14'}`}>
        <h2
          className={`font-serif-display text-balance break-words font-semibold tracking-tight text-[var(--ink)] ${
            isExpression ? 'text-2xl leading-snug sm:text-3xl' : 'text-[40px] leading-[1.12] sm:text-5xl'
          }`}
        >
          {word.word}
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          {word.ipa && (
            <span className="font-mono text-sm text-[var(--ink-soft)]">{word.ipa}</span>
          )}
          {word.pos && (
            <span className="rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-xs text-[var(--ink-soft)]">
              {word.pos}
            </span>
          )}
        </div>
        {!revealed && isKeyWord && word.example && (
          <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--raised)]/80 px-4 py-3 text-left">
            <div className="text-[11px] font-medium text-[var(--muted)]">语境英译中</div>
            <p className="mt-1 text-sm leading-relaxed text-[var(--ink)]">
              {highlightWordInText(word.example, word.word)}
            </p>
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
          {/* High-frequency secondary-meaning spotlight */}
          {secondaryEntry && (
            <div className="rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/[0.08] p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-[var(--amber)]/40 bg-[var(--amber)]/15 px-1.5 py-0.5 text-xs font-semibold text-[var(--amber)]">
                  生义
                </span>
                <span className="text-xs font-medium text-[var(--amber)]">高频熟词生义</span>
              </div>
              <div className="mt-2.5 grid gap-2 text-sm sm:grid-cols-2">
                <div className="text-[var(--ink-soft)]">
                  <span className="text-xs text-[var(--muted)]">常见熟义：</span>
                  {secondaryEntry.commonMeaning}
                </div>
                <div className="font-medium text-[var(--ink)]">
                  <span className="text-xs font-normal text-[var(--amber)]">考场生义：</span>
                  {secondaryEntry.secondaryMeaning}
                </div>
              </div>
              <p className="mt-2 border-t border-[var(--amber)]/20 pt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                {highlightWordInText(secondaryEntry.examExample, word.word)}
              </p>
            </div>
          )}

          {/* High-frequency meanings */}
          <div>
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
              <span>{isExpression ? '表达含义' : '高频释义'}</span>
              {word.meanings.length >= 2 && (
                <span className="rounded bg-[var(--raised)] px-1.5 py-0.5 text-[11px] text-[var(--ink-soft)]">
                  主攻义项 {targetSenseIndex + 1}/{Math.min(word.meanings.length, 4)}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[19px] font-medium leading-relaxed text-[var(--ink)]">
              {primaryMeanings.join('；')}
            </p>
            {targetSenseIndex >= primaryMeanings.length && word.meanings[targetSenseIndex] && (
              <p className="mt-1.5 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2.5 py-1.5 text-sm text-[var(--accent)]">
                本轮考核义项：{word.meanings[targetSenseIndex]}
              </p>
            )}
            {extraMeanings.length > 0 && (
              <div className="mt-1">
                <button
                  type="button"
                  onClick={() => setShowExtended((v) => !v)}
                  className="inline-flex min-h-[44px] items-center text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  {showExtended ? '收起拓展义项' : `查看 ${extraMeanings.length} 个拓展义项`}
                </button>
                {showExtended && (
                  <p className="pb-1 text-sm text-[var(--ink-soft)]">
                    {extraMeanings.join('；')}
                  </p>
                )}
              </div>
            )}
            {obscureMeanings.length > 0 && (
              <div className="mt-1">
                <button
                  type="button"
                  aria-expanded={showObscure}
                  onClick={() => setShowObscure((v) => !v)}
                  className="inline-flex min-h-[36px] items-center text-xs text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
                >
                  {showObscure
                    ? '收起生僻/专业义项'
                    : `生僻/专业义项（${obscureMeanings.length} 项，不计入测验）`}
                </button>
                {showObscure && (
                  <p className="pb-1 text-xs text-[var(--muted)]">
                    {obscureMeanings.join('；')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Exam-style example with click-to-toggle translation */}
          {word.example && (
            <div className="rounded-xl bg-[var(--raised)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--muted)]">
                  {isExpression ? '写作例句' : '语境例句'}
                </span>
                {word.translation && (
                  <button
                    type="button"
                    onClick={() => setShowTranslation((v) => !v)}
                    className="-my-2 inline-flex min-h-[44px] items-center gap-1 px-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                  >
                    {showTranslation ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showTranslation ? '隐藏译文' : '显示译文'}
                  </button>
                )}
              </div>
              <p className="mt-2 text-[15px] leading-relaxed text-[var(--ink)]">
                {highlightWordInText(word.example, word.word)}
              </p>
              {word.translation && showTranslation && (
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                  {word.translation}
                </p>
              )}
            </div>
          )}

          {isExpression && word.tip && (
            <div className="rounded-xl border border-[var(--line)] px-4 py-3 text-sm leading-relaxed text-[var(--ink-soft)]">
              <span className="mr-1.5 font-medium text-[var(--ink)]">写作升级：</span>
              {word.tip}
            </div>
          )}

          {/* Secondary Disclosures (Default Collapsed so Mobile Back Card Fits on 1 Screen) */}
          <div className="space-y-2">
            {(word.collocations.length > 0 || word.family) && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60">
                <button
                  type="button"
                  aria-expanded={showCollocations}
                  onClick={() => setShowCollocations((v) => !v)}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <span>{isExpression ? '关联表达' : '常考搭配与词族派生'}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${
                      showCollocations ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {showCollocations && (
                  <div className="animate-card-reveal grid gap-3.5 border-t border-[var(--line)] px-3.5 py-3 sm:grid-cols-2">
                    {word.collocations.length > 0 && (
                      <div>
                        <div className="text-xs font-medium text-[var(--muted)]">
                          {isExpression ? '关联表达' : '常考搭配'}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {word.collocations.slice(0, 4).map((col) => (
                            <span
                              key={col}
                              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)]"
                            >
                              {col}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {word.family && (
                      <div>
                        <div className="text-xs font-medium text-[var(--muted)]">词族拓展</div>
                        <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">{word.family}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* On-demand Wikimedia + Custom mnemonic image (only for regular words) */}
            {!isExpression && (
              <EnglishWordMedia wordId={word.id} wordText={word.word} revealed={revealed} />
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
        </div>
      )}

      <WordFeedbackModal
        open={feedbackOpen}
        wordId={word.id}
        wordText={word.word}
        bookId={bookLabel || ''}
        subject="english"
        onClose={() => setFeedbackOpen(false)}
      />
    </article>
  );
}
