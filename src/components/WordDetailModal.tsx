import { X } from 'lucide-react';
import type { VocabWord } from '../types/vocab';
import { EnglishCard } from './EnglishCard';
import { WenyanCard } from './WenyanCard';

interface WordDetailModalProps {
  word: VocabWord | null;
  isFavorite: boolean;
  onClose: () => void;
  onSpeak: (text: string) => void;
  onToggleFavorite: (wordId: string) => void;
  onStudySingle: (word: VocabWord) => void;
}

export function WordDetailModal({
  word,
  isFavorite,
  onClose,
  onSpeak,
  onToggleFavorite,
  onStudySingle
}: WordDetailModalProps) {
  if (!word) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="词条详情"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] shadow-xl">
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] px-4 py-2 sm:px-5">
          <span className="text-xs font-medium text-[var(--muted)]">词条详情</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Card Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {word.subject === 'wenyan' ? (
            <WenyanCard
              key={word.id}
              word={word}
              revealed={true}
              isFavorite={isFavorite}
              isReview={false}
              onReveal={() => {}}
              onSpeak={() => onSpeak(word.word)}
              onToggleFavorite={() => onToggleFavorite(word.id)}
            />
          ) : (
            <EnglishCard
              key={word.id}
              word={word}
              revealed={true}
              isFavorite={isFavorite}
              isReview={false}
              onReveal={() => {}}
              onSpeak={() => onSpeak(word.word)}
              onToggleFavorite={() => onToggleFavorite(word.id)}
            />
          )}
        </div>

        {/* Sticky Footer Actions (never clipped below viewport on 375px) */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-4 py-2 text-sm text-[var(--ink-soft)] hover:bg-[var(--raised)]"
          >
            关闭
          </button>
          <button
            type="button"
            onClick={() => {
              onStudySingle(word);
              onClose();
            }}
            className="min-h-[44px] rounded-xl bg-[var(--cta-bg)] px-5 py-2 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
          >
            加入今日练习
          </button>
        </div>
      </div>
    </div>
  );
}
