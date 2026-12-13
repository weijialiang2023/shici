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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--muted)]">词条详情</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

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

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--line-strong)] px-4 py-2 text-sm text-[var(--ink-soft)] hover:bg-[var(--raised)]"
          >
            关闭
          </button>
          <button
            type="button"
            onClick={() => {
              onStudySingle(word);
              onClose();
            }}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:opacity-90"
          >
            加入今日练习
          </button>
        </div>
      </div>
    </div>
  );
}
