import { ChevronDown, ChevronUp, GitFork } from 'lucide-react';
import type { WenyanEtymologyEntry } from '../types/vocab';
import { highlightWordInText } from '../lib/highlight';

interface WenyanEtymologyGraphProps {
  entry: WenyanEtymologyEntry;
  expanded: boolean;
  onToggle: () => void;
}

export function WenyanEtymologyGraph({ entry, expanded, onToggle }: WenyanEtymologyGraphProps) {
  const branches = entry.branches;
  const gridColsClass =
    branches.length <= 2 ? 'grid-cols-2' : branches.length === 3 ? 'grid-cols-3' : 'grid-cols-4';

  return (
    <section
      aria-label="字源与词义引申脉络"
      className="rounded-2xl border border-[var(--line)] bg-[var(--bg)]/60 p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
          <GitFork className="h-3.5 w-3.5 text-[var(--amber)]" aria-hidden="true" />
          字源与词义引申脉络
        </span>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)] transition-[transform,background-color,color] duration-150 ease-out hover:bg-[var(--raised)] hover:text-[var(--ink)] active:scale-95"
        >
          <span>{expanded ? '收起' : '展开'}</span>
          <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1 font-mono text-[10px] text-[var(--muted)] sm:inline-block">
            M
          </kbd>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
      </div>

      {expanded && (
        <div className="animate-card-reveal mt-3.5">
          {/* Root node: glyph origin + root meaning */}
          <div className="mx-auto max-w-xl rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/[0.06] px-3.5 py-2.5">
            <div className="flex items-start gap-3">
              <span className="font-serif-display inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--amber)]/40 bg-[var(--surface)] text-lg font-semibold text-[var(--ink)]">
                {entry.char}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-[var(--amber)]/35 bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--amber)]">
                    本义
                  </span>
                  <span className="text-xs font-medium text-[var(--amber)]">{entry.originHint}</span>
                </div>
                <div className="mt-1 text-sm font-medium leading-snug text-[var(--ink)]">
                  {entry.rootMeaning}
                </div>
              </div>
            </div>
          </div>

          {/* Desktop SVG-manifold tree layout */}
          <div className="hidden sm:block">
            <div className="-mx-1.5">
              <svg
                viewBox={`0 0 ${Math.max(1, branches.length) * 100} 26`}
                preserveAspectRatio="none"
                aria-hidden="true"
                className="block h-6 w-full"
              >
                <line
                  x1={Math.max(1, branches.length) * 50}
                  y1={0}
                  x2={Math.max(1, branches.length) * 50}
                  y2={13}
                  stroke="var(--line-strong)"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                />
                {branches.length > 1 && (
                  <line
                    x1={50}
                    y1={13}
                    x2={branches.length * 100 - 50}
                    y2={13}
                    stroke="var(--line-strong)"
                    strokeWidth="1.25"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {branches.map((_, idx) => (
                  <line
                    key={idx}
                    x1={idx * 100 + 50}
                    y1={13}
                    x2={idx * 100 + 50}
                    y2={26}
                    stroke="var(--line-strong)"
                    strokeWidth="1.25"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
              <div className={`grid ${gridColsClass}`}>
                {branches.map((branch, idx) => (
                  <div key={idx} className="min-w-0 px-1.5 flex flex-col">
                    <div className="relative flex flex-1 flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface)]"
                      />
                      <span className="inline-flex w-fit max-w-full rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                        → {branch.link}
                      </span>
                      <div className="mt-2 text-sm font-medium leading-snug text-[var(--ink)]">
                        {branch.meaning}
                      </div>
                      <p className="font-serif-display mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">
                        {highlightWordInText(branch.example, entry.char)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Mobile vertical indented tree */}
          <div className="ml-4 space-y-2.5 border-l border-[var(--line-strong)] pl-3.5 pt-3 sm:hidden">
            {branches.map((branch, idx) => (
              <div key={idx} className="relative min-w-0">
                <span aria-hidden="true" className="absolute -left-3.5 top-4 h-px w-3.5 bg-[var(--line-strong)]" />
                <span
                  aria-hidden="true"
                  className="absolute -left-[17px] top-[13px] h-1.5 w-1.5 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg)]"
                />
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                  <span className="inline-flex max-w-full break-words rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                    → {branch.link}
                  </span>
                  <div className="mt-1.5 break-words text-sm font-medium text-[var(--ink)]">
                    {branch.meaning}
                  </div>
                  <p className="font-serif-display mt-1 break-words text-xs leading-relaxed text-[var(--ink-soft)]">
                    {highlightWordInText(branch.example, entry.char)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
