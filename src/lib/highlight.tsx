import type { ReactNode } from 'react';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function englishStem(word: string): string {
  if (word.length > 4 && /[ey]$/.test(word)) return word.slice(0, -1);
  return word;
}

export function highlightWordInText(text: string, target: string): ReactNode {
  const cleanTarget = target.trim();
  if (!text || !cleanTarget) return text;

  const isCjk = /[\u3400-\u9fff]/.test(cleanTarget);
  const pattern = isCjk
    ? new RegExp(`(${escapeRegExp(cleanTarget)})`, 'g')
    : /\s/.test(cleanTarget)
      ? new RegExp(`\\b(${escapeRegExp(cleanTarget)})\\b`, 'gi')
      : new RegExp(`\\b(${escapeRegExp(englishStem(cleanTarget))}[a-z]*)`, 'gi');

  const parts = text.split(pattern);
  if (parts.length === 1) return text;

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="rounded-xs bg-transparent font-medium text-[var(--ink)] shadow-[inset_0_-2px_0_var(--accent)]"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}
