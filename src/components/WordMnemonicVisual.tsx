import { analyzeWordMorphemes } from '../lib/morphemes';

interface WordMnemonicVisualProps {
  wordText: string;
  hint: string;
}

const KIND_STYLES: Record<'prefix' | 'root' | 'suffix' | 'stem', string> = {
  prefix: 'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]',
  root: 'border-[var(--ok)]/35 bg-[var(--ok)]/10 text-[var(--ok)]',
  suffix: 'border-[var(--amber)]/35 bg-[var(--amber)]/10 text-[var(--amber)]',
  stem: 'border-[var(--line-strong)] bg-[var(--raised)] text-[var(--ink)]'
};

const KIND_LABELS: Record<'prefix' | 'root' | 'suffix' | 'stem', string> = {
  prefix: '前缀',
  root: '词根',
  suffix: '后缀',
  stem: '词干'
};

export function WordMnemonicVisual({ wordText, hint }: WordMnemonicVisualProps) {
  const analysis = analyzeWordMorphemes(wordText);
  const initial = (wordText.trim()[0] || '?').toUpperCase();

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-4 py-4 text-center">
      {analysis.hasMatch ? (
        <div className="w-full space-y-2">
          <div className="text-[11px] font-medium text-[var(--muted)]">离线词根词缀拆解</div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {analysis.parts.map((part, idx) => (
              <div
                key={`${part.kind}-${part.text}-${idx}`}
                className={`flex flex-col items-center rounded-lg border px-2.5 py-1.5 ${KIND_STYLES[part.kind]}`}
              >
                <span className="font-mono text-xs font-semibold">{part.text}</span>
                <span className="mt-0.5 text-[10px] opacity-90">
                  {KIND_LABELS[part.kind]} · {part.meaning}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <svg
          width="52"
          height="52"
          viewBox="0 0 56 56"
          aria-hidden="true"
          className="text-[var(--accent)]"
        >
          <rect
            x="2"
            y="2"
            width="52"
            height="52"
            rx="14"
            fill="var(--accent-soft)"
            stroke="currentColor"
            strokeOpacity="0.25"
          />
          <text
            x="28"
            y="35"
            textAnchor="middle"
            fill="currentColor"
            fontSize="24"
            fontWeight="600"
            fontFamily="Georgia, serif"
          >
            {initial}
          </text>
        </svg>
      )}
      <p className="max-w-xs text-[11px] leading-relaxed text-[var(--muted)]">{hint}</p>
    </div>
  );
}
