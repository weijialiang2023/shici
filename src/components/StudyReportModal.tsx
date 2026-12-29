import { useEffect, useMemo, useState } from 'react';
import { Crown, FileText, Loader2, Printer, X } from 'lucide-react';
import { db } from '../db/database';
import { computeRetentionMetrics, toDateKey } from '../lib/srs';
import { loadSearchIndex } from '../lib/vocab';
import type {
  BookMeta,
  ReviewEventRecord,
  StudyLog,
  WordProgress
} from '../types/vocab';

interface StudyReportModalProps {
  open: boolean;
  isPro: boolean;
  books: BookMeta[];
  activeBookId: string;
  progressList: WordProgress[];
  reviewEvents: ReviewEventRecord[];
  logs: StudyLog[];
  onClose: () => void;
  onOpenPro: (reason?: string) => void;
}

interface ReportWordRow {
  wordId: string;
  bookTitle: string;
  word: string;
  phonetic: string;
  meaning: string;
  lapses: number;
  easeFactor: number;
  isMistake: boolean;
  isFavorite: boolean;
  subject: 'english' | 'wenyan';
}

type PrintMode = 'dictation' | 'answer';

export function StudyReportModal({
  open,
  isPro,
  books,
  activeBookId,
  progressList,
  reviewEvents,
  logs,
  onClose,
  onOpenPro
}: StudyReportModalProps) {
  const [printMode, setPrintMode] = useState<PrintMode>('dictation');
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<ReportWordRow[]>([]);
  const [totalWeakCount, setTotalWeakCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);

    void (async () => {
      try {
        const vocabEntries = await db.vocabBook.toArray();
        const vocabMap = new Map(vocabEntries.map((v) => [v.wordId, v]));
        const progressMap = new Map(progressList.map((p) => [p.wordId, p]));
        const candidateIds = new Set<string>();

        for (const v of vocabEntries) {
          if (v.isMistake || v.isFavorite) candidateIds.add(v.wordId);
        }
        for (const p of progressList) {
          if (p.lapses > 0 || p.easeFactor < 2.1) candidateIds.add(p.wordId);
        }

        const scored = Array.from(candidateIds).map((wordId) => {
          const v = vocabMap.get(wordId);
          const p = progressMap.get(wordId);
          const bookId = v?.bookId || p?.bookId || activeBookId;
          const isMistake = Boolean(v?.isMistake);
          const isFavorite = Boolean(v?.isFavorite);
          const lapses = p?.lapses ?? 0;
          const easeFactor = p?.easeFactor ?? 2.5;
          const priority =
            (isMistake ? 1000 : 0) +
            lapses * 100 +
            Math.max(0, Math.round((2.5 - easeFactor) * 100)) +
            (isFavorite ? 40 : 0);
          return { wordId, bookId, isMistake, isFavorite, lapses, easeFactor, priority };
        });

        scored.sort((a, b) => b.priority - a.priority);
        const top = scored.slice(0, 60);
        const bookMap = new Map(books.map((b) => [b.id, b]));
        const neededBookIds = Array.from(new Set(top.map((item) => item.bookId)));

        const indexMap = new Map<string, Map<string, [string, string, string]>>();
        await Promise.all(
          neededBookIds.map(async (bid) => {
            const meta = bookMap.get(bid);
            if (!meta) return;
            try {
              const tuples = await loadSearchIndex(meta);
              const m = new Map<string, [string, string, string]>();
              for (const t of tuples) {
                // tuple: [id, word, phonetic/pinyin, meaning]
                m.set(t[0], [t[1], t[2], t[3]]);
              }
              indexMap.set(bid, m);
            } catch {
              // ignore individual book index errors
            }
          })
        );

        const resolved: ReportWordRow[] = [];
        for (const item of top) {
          const meta = bookMap.get(item.bookId);
          const found = indexMap.get(item.bookId)?.get(item.wordId);
          if (!found) continue;
          resolved.push({
            wordId: item.wordId,
            bookTitle: meta?.title || item.bookId,
            word: found[0],
            phonetic: found[1],
            meaning: found[2],
            lapses: item.lapses,
            easeFactor: item.easeFactor,
            isMistake: item.isMistake,
            isFavorite: item.isFavorite,
            subject: meta?.subject === 'wenyan' ? 'wenyan' : 'english'
          });
        }

        if (!cancelled) {
          setTotalWeakCount(scored.length);
          setRows(resolved);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeBookId, books, open, progressList]);

  const metrics = useMemo(() => {
    const retention = computeRetentionMetrics(reviewEvents);
    const totalLearned = progressList.length;
    const totalMastered = progressList.filter((p) => p.state === 'mastered').length;
    const recentKeys = new Set<string>();
    const now = new Date();
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      recentKeys.add(toDateKey(d));
    }
    const activeLast7 = logs.filter(
      (l) => recentKeys.has(l.dateKey) && l.learnedCount + l.reviewedCount > 0
    ).length;

    return {
      totalLearned,
      totalMastered,
      activeLast7,
      day1Acc: retention.day1to2.accuracyPct,
      day7Acc: retention.day7plus.accuracyPct
    };
  }, [logs, progressList, reviewEvents]);

  if (!open) return null;

  const FREE_PREVIEW_LIMIT = 5;
  const isLockedPreview = !isPro && rows.length > FREE_PREVIEW_LIMIT;
  const visibleRows = isLockedPreview ? rows.slice(0, FREE_PREVIEW_LIMIT) : rows;
  const canPrint = isPro || rows.length <= FREE_PREVIEW_LIMIT;
  const todayLabel = toDateKey();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="A4 考前错词诊断卷"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="shici-print-dialog flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl">
        {/* Toolbar (hidden on print) */}
        <div className="shici-no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--ink)]">A4 考前错词诊断卷</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs">
              <button
                type="button"
                aria-pressed={printMode === 'dictation'}
                onClick={() => setPrintMode('dictation')}
                className={`min-h-[34px] rounded-md px-2.5 font-medium ${
                  printMode === 'dictation'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                默写自测版
              </button>
              <button
                type="button"
                aria-pressed={printMode === 'answer'}
                onClick={() => setPrintMode('answer')}
                className={`min-h-[34px] rounded-md px-2.5 font-medium ${
                  printMode === 'answer'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)]'
                }`}
              >
                对照解析版
              </button>
            </div>

            {canPrint ? (
              <button
                type="button"
                disabled={loading || rows.length === 0}
                onClick={() => window.print()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-3.5 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-45"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                打印 / 导出 PDF
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenPro(`开通拾词 Pro 解锁全部 ${totalWeakCount} 个弱项词 A4 试卷打印与 PDF 导出。`)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-3.5 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                开通 Pro 打印完整版
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="shici-print-sheet flex-1 overflow-y-auto p-4 sm:p-6">
          <header className="border-b border-[var(--line-strong)] pb-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-serif-display text-xl font-semibold text-[var(--ink)]">
                拾词 · 考前弱项诊断与错词强化卷
              </h3>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                生成日期：{todayLabel} · {printMode === 'dictation' ? '默写自测版' : '对照解析版'}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs text-[var(--ink-soft)] sm:grid-cols-4">
              <div className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5 tabular-nums">
                累计学过 <strong className="text-[var(--ink)]">{metrics.totalLearned}</strong> 词
              </div>
              <div className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5 tabular-nums">
                已掌握 <strong className="text-[var(--ok)]">{metrics.totalMastered}</strong> 词
              </div>
              <div className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5 tabular-nums">
                近 7 天打卡 <strong className="text-[var(--ink)]">{metrics.activeLast7}/7</strong> 天
              </div>
              <div className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5 tabular-nums">
                隔天 / 7天留存{' '}
                <strong className="text-[var(--ink)]">
                  {metrics.day1Acc !== null ? `${metrics.day1Acc}%` : '—'} /{' '}
                  {metrics.day7Acc !== null ? `${metrics.day7Acc}%` : '—'}
                </strong>
              </div>
            </div>
          </header>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
              正在汇总错词与低记忆强度词条…
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-[var(--ink-soft)]">目前还没有需要强化的错词或收藏词</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                先背诵并标记错词或收藏词，再来生成你的专属 A4 考前诊断卷。
              </p>
            </div>
          ) : (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-xs text-[var(--muted)]">
                <span>
                  弱项词清单（共命中 <strong className="text-[var(--ink)] tabular-nums">{totalWeakCount}</strong> 个，按易错度排序）
                </span>
                {isLockedPreview && (
                  <span className="shici-no-print text-[var(--amber)]">当前为免费预览（前 {FREE_PREVIEW_LIMIT} 词）</span>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[var(--bg)] text-[var(--muted)]">
                    <tr>
                      <th className="w-10 border-b border-[var(--line)] px-2.5 py-2 font-medium">#</th>
                      <th className="border-b border-[var(--line)] px-2.5 py-2 font-medium">词条</th>
                      <th className="border-b border-[var(--line)] px-2.5 py-2 font-medium">
                        {printMode === 'dictation' ? '默写区（写出核心释义）' : '核心释义'}
                      </th>
                      <th className="w-20 border-b border-[var(--line)] px-2.5 py-2 font-medium text-right">
                        标签
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {visibleRows.map((row, idx) => (
                      <tr key={`${row.wordId}_${idx}`} className="break-inside-avoid">
                        <td className="px-2.5 py-2.5 text-[var(--muted)] tabular-nums">{idx + 1}</td>
                        <td className="px-2.5 py-2.5">
                          <div className="font-semibold text-[var(--ink)]">{row.word}</div>
                          {row.phonetic && (
                            <div className="font-mono text-[10px] text-[var(--muted)]">{row.phonetic}</div>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-[var(--ink-soft)]">
                          {printMode === 'dictation' ? (
                            <div className="h-5 border-b border-dashed border-[var(--line-strong)]" />
                          ) : (
                            <span>{row.meaning}</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-right text-[10px] text-[var(--muted)] whitespace-nowrap">
                          {row.isMistake ? '错词' : row.lapses > 0 ? `忘${row.lapses}次` : '收藏'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isLockedPreview && (
                <div className="shici-no-print mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/60 p-4">
                  <div className="text-xs leading-relaxed text-[var(--ink)]">
                    还有 <strong>{Math.max(0, totalWeakCount - FREE_PREVIEW_LIMIT)}</strong> 个高频错词与弱项词未展开。
                    开通拾词 Pro 解锁完整 A4 试卷打印 / PDF 导出（含默写自测版与解析版）。
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPro(`开通拾词 Pro 解锁全部 ${totalWeakCount} 个弱项词 A4 试卷打印与 PDF 导出。`)
                    }
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
                  >
                    <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                    解锁完整版
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
