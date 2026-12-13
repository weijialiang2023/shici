import { useEffect, useState } from 'react';
import { Eye, EyeOff, Star, Volume2 } from 'lucide-react';
import type { VocabWord } from '../types/vocab';
import { highlightWordInText } from '../lib/highlight';
import { EnglishWordMedia } from './EnglishWordMedia';

interface EnglishCardProps {
  word: VocabWord;
  revealed: boolean;
  isFavorite: boolean;
  isReview: boolean;
  onReveal: () => void;
  onSpeak: () => void;
  onToggleFavorite: () => void;
}

export function EnglishCard({
  word,
  revealed,
  isFavorite,
  isReview,
  onReveal,
  onSpeak,
  onToggleFavorite
}: EnglishCardProps) {
  const [showTranslation, setShowTranslation] = useState(true);
  const [showExtended, setShowExtended] = useState(false);

  useEffect(() => {
    setShowExtended(false);
  }, [word.id]);

  const primaryMeanings = word.coreMeanings.length > 0 ? word.coreMeanings : word.meanings.slice(0, 2);
  const extraMeanings = word.extendedMeanings.length > 0
    ? word.extendedMeanings
    : word.meanings.slice(primaryMeanings.length);

  return (
    <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          高中英语 · {isReview ? '复习' : '新词'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSpeak}
            aria-label="朗读单词"
            title="朗读 (R)"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <Volume2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? '取消收藏' : '收藏'}
            aria-pressed={isFavorite}
            title="收藏 (S)"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              isFavorite
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
            }`}
          >
            <Star className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Word Hero */}
      <div className={`transition-all ${revealed ? 'py-5' : 'py-14 sm:py-16'}`}>
        <h2 className="font-serif-display text-4xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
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
        {!revealed && (
          <p className="mt-6 text-sm text-[var(--muted)]">
            先回忆高频释义，再按 <kbd className="rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-soft)]">Space</kbd> 或点击下方按钮翻面
          </p>
        )}
      </div>

      {!revealed ? (
        <div className="border-t border-[var(--line)] pt-5">
          <button
            type="button"
            onClick={onReveal}
            className="w-full rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 sm:w-auto"
          >
            显示释义与真题例句
          </button>
        </div>
      ) : (
        <div className="space-y-5 border-t border-[var(--line)] pt-5">
          {/* High-frequency meanings */}
          <div>
            <div className="text-xs font-medium text-[var(--muted)]">高频释义</div>
            <p className="mt-1.5 text-lg font-medium leading-relaxed text-[var(--ink)]">
              {primaryMeanings.join('；')}
            </p>
            {extraMeanings.length > 0 && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setShowExtended((v) => !v)}
                  className="text-xs text-[var(--accent)] hover:underline"
                >
                  {showExtended ? '收起拓展义项' : `查看 ${extraMeanings.length} 个拓展义项`}
                </button>
                {showExtended && (
                  <p className="mt-1.5 text-sm text-[var(--ink-soft)]">
                    {extraMeanings.join('；')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* On-demand Wikimedia + Custom mnemonic image (ONLY when revealed) */}
          <EnglishWordMedia wordId={word.id} wordText={word.word} revealed={revealed} />

          {/* Exam-style example with click-to-toggle translation */}
          {word.example && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--muted)]">语境例句</span>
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

          {/* Collocations & Word family */}
          {(word.collocations.length > 0 || word.family) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {word.collocations.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-[var(--muted)]">常考搭配</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {word.collocations.slice(0, 4).map((col) => (
                      <span
                        key={col}
                        className="rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--ink-soft)]"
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
    </article>
  );
}
