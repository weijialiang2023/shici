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
      className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
          <GitFork className="h-3.5 w-3.5 text-[var(--amber)]" />
          字源与词义引申脉络
        </span>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
        >
          <span>{expanded ? '收起' : '展开'}</span>
          <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1 font-mono text-[10px] text-[var(--muted)] sm:inline-block">
            M
          </kbd>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-3.5">
          {/* Root node: glyph origin + root meaning */}
          <div className="mx-auto max-w-xl rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/[0.08] px-3.5 py-2.5">
            <div className="flex items-start gap-3">
              <span className="font-serif-display inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--amber)]/40 bg-[var(--surface)] text-lg font-semibold text-[var(--ink)]">
                {entry.char}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[var(--amber)]">{entry.originHint}</div>
                <div className="mt-0.5 text-sm font-medium text-[var(--ink)]">
                  本义：{entry.rootMeaning}
                </div>
              </div>
            </div>
          </div>

          {/* Desktop tree layout */}
          <div className="hidden sm:block">
            <div className="mx-auto h-4 w-px bg-[var(--line-strong)]" />
            <div className={`grid gap-2.5 ${gridColsClass}`}>
              {branches.map((branch, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === branches.length - 1;
                return (
                  <div key={idx} className="relative flex min-w-0 flex-col pt-3.5">
                    {branches.length > 1 && (
                      <div
                        className={`absolute top-0 h-px bg-[var(--line-strong)] ${
                          isFirst
                            ? 'left-1/2 -right-2.5'
                            : isLast
                              ? 'left-0 right-1/2'
                              : 'left-0 -right-2.5'
                        }`}
                      />
                    )}
                    <div className="absolute left-1/2 top-0 h-3.5 w-px -translate-x-1/2 bg-[var(--line-strong)]" />
                    <div className="flex flex-1 flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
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
                );
              })}
            </div>
          </div>

          {/* Mobile vertical indented tree */}
          <div className="ml-3.5 space-y-2.5 border-l border-[var(--line-strong)] pl-3.5 pt-3 sm:hidden">
            {branches.map((branch, idx) => (
              <div key={idx} className="relative min-w-0">
                <span className="absolute -left-3.5 top-4 h-px w-3.5 bg-[var(--line-strong)]" />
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
