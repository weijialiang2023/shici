import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Bookmark, BookOpen, CheckCircle2, ClipboardCheck, Download, Loader2, Search, Star } from 'lucide-react';
import type {
  BookMeta,
  BookStage,
  SearchTuple,
  SecondaryMeaningEntry,
  UnitShard,
  VocabBookEntry,
  VocabWord,
  WordBookMembershipMap,
  WordProgress
} from '../types/vocab';
import { findWordById, loadSearchIndex, loadUnitShard, loadWordBookMembership } from '../lib/vocab';
import { loadSecondaryMeaningsMap } from '../lib/secondaryMeanings';
import { getWordReviewStatus } from '../lib/wenyanReview';
import { downloadBookOffline, getBookOfflineStatus, type OfflineBookStatus } from '../lib/offlinePacks';

const STAGE_TABS: { id: BookStage; label: string }[] = [
  { id: 'junior', label: '初中 / 中考' },
  { id: 'senior', label: '高中 / 高考' },
  { id: 'cambridge', label: '剑桥 / 留学' },
  { id: 'university', label: '大学四六级' }
];

interface LibraryPageProps {
  books: BookMeta[];
  activeBook: BookMeta;
  progressMap: Map<string, WordProgress>;
  vocabBookMap: Map<string, VocabBookEntry>;
  onSwitchBook: (bookId: string) => void;
  onGoToToday?: () => void;
  onToggleFavorite: (wordId: string) => Promise<void>;
  onOpenWord: (word: VocabWord) => void;
  onStartQuiz: (words: VocabWord[], title: string) => void;
}

export function LibraryPage({
  books,
  activeBook,
  progressMap,
  vocabBookMap,
  onSwitchBook,
  onGoToToday,
  onToggleFavorite,
  onOpenWord,
  onStartQuiz
}: LibraryPageProps) {
  const [tab, setTab] = useState<'units' | 'favorites' | 'mistakes' | 'secondary'>('units');
  const [selectedStage, setSelectedStage] = useState<BookStage>(activeBook.stage ?? 'senior');
  const [selectedUnitId, setSelectedUnitId] = useState<number>(activeBook.units[0]?.id ?? 1);
  const [shard, setShard] = useState<UnitShard | null>(null);
  const [searchIndex, setSearchIndex] = useState<SearchTuple[]>([]);
  const [secondaryMap, setSecondaryMap] = useState<Record<string, SecondaryMeaningEntry>>({});
  const [membershipMap, setMembershipMap] = useState<WordBookMembershipMap | null>(null);
  const [query, setQuery] = useState('');
  const [loadingShard, setLoadingShard] = useState(false);
  const [shardError, setShardError] = useState<string | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [launchingQuiz, setLaunchingQuiz] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [offlineStatus, setOfflineStatus] = useState<OfflineBookStatus | null>(null);
  const [downloadingBook, setDownloadingBook] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{ done: number; total: number } | null>(null);
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null);

  const stageBooks = useMemo(
    () => books.filter((b) => (b.stage ?? 'senior') === selectedStage),
    [books, selectedStage]
  );

  useEffect(() => {
    let cancelled = false;
    void loadWordBookMembership().then((map) => {
      if (!cancelled && map) setMembershipMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const learnedCountByBook = useMemo(() => {
    const counts: Record<string, number> = {};
    if (!membershipMap) return counts;
    const { books: bookOrder, membership } = membershipMap;
    for (const wordId of progressMap.keys()) {
      const mask = membership[wordId];
      if (!mask) continue;
      for (let i = 0; i < bookOrder.length; i += 1) {
        if ((mask & (1 << i)) !== 0) {
          const bid = bookOrder[i];
          counts[bid] = (counts[bid] || 0) + 1;
        }
      }
    }
    return counts;
  }, [membershipMap, progressMap]);

  useEffect(() => {
    setSelectedUnitId(activeBook.units[0]?.id ?? 1);
    setQuery('');
    if (activeBook.stage) setSelectedStage(activeBook.stage);
    if (activeBook.subject !== 'english') {
      setTab((prev) => (prev === 'secondary' ? 'units' : prev));
    }
    let cancelled = false;
    setLoadingIndex(true);
    setIndexError(null);
    loadSearchIndex(activeBook)
      .then((idx) => {
        if (!cancelled) setSearchIndex(idx);
      })
      .catch(() => {
        if (!cancelled) {
          setSearchIndex([]);
          setIndexError('词库索引暂未缓存，请联网后再搜索或查看专题列表。');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingIndex(false);
      });
    if (activeBook.subject === 'english') {
      void loadSecondaryMeaningsMap().then((map) => {
        if (!cancelled) setSecondaryMap(map);
      });
    } else {
      setSecondaryMap({});
    }
    return () => {
      cancelled = true;
    };
  }, [activeBook]);

  useEffect(() => {
    let cancelled = false;
    setOfflineMsg(null);
    setDownloadProgress(null);
    void getBookOfflineStatus(activeBook).then((st) => {
      if (!cancelled) setOfflineStatus(st);
    });
    return () => {
      cancelled = true;
    };
  }, [activeBook]);

  async function handleDownloadActiveBook() {
    if (downloadingBook) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOfflineMsg('当前处于离线状态，联网后可一键缓存整本词书。');
      return;
    }
    setDownloadingBook(true);
    setOfflineMsg(null);
    setDownloadProgress({ done: 0, total: activeBook.units.length + 1 });
    try {
      const st = await downloadBookOffline(activeBook, (done, total) => {
        setDownloadProgress({ done, total });
      });
      setOfflineStatus(st);
      setOfflineMsg(`已完整缓存「${activeBook.shortTitle}」（断网也可自由浏览、搜索与背词）`);
    } catch {
      setOfflineMsg('部分分片缓存失败，请检查网络后重试。');
    } finally {
      setDownloadingBook(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setLoadingShard(true);
    setShardError(null);
    loadUnitShard(activeBook, selectedUnitId)
      .then((data) => {
        if (!cancelled) setShard(data);
      })
      .catch(() => {
        if (!cancelled) {
          setShard(null);
          setShardError('该单元词表暂未缓存，连接网络后点击重试即可加载。');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingShard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBook, retryToken, selectedUnitId]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const matched: SearchTuple[] = [];
    for (const tuple of searchIndex) {
      if (
        tuple[1].toLowerCase().includes(q) ||
        tuple[3].toLowerCase().includes(q) ||
        tuple[2].toLowerCase().includes(q)
      ) {
        matched.push(tuple);
        if (matched.length >= 60) break;
      }
    }
    return matched;
  }, [query, searchIndex]);

  const secondaryTuples = useMemo(() => {
    if (activeBook.subject !== 'english') return [];
    return searchIndex.filter(([, wordText]) => Boolean(secondaryMap[wordText.trim().toLowerCase()]));
  }, [activeBook.subject, searchIndex, secondaryMap]);

  const notebookTuples = useMemo(() => {
    if (tab === 'units') return [];
    if (tab === 'secondary') return secondaryTuples;
    return searchIndex.filter(([wordId]) => {
      const entry = vocabBookMap.get(wordId);
      if (!entry) return false;
      return tab === 'favorites' ? entry.isFavorite : entry.isMistake;
    });
  }, [searchIndex, secondaryTuples, tab, vocabBookMap]);

  const favoriteCount = useMemo(
    () => searchIndex.filter(([id]) => vocabBookMap.get(id)?.isFavorite).length,
    [searchIndex, vocabBookMap]
  );
  const mistakeCount = useMemo(
    () => searchIndex.filter(([id]) => vocabBookMap.get(id)?.isMistake).length,
    [searchIndex, vocabBookMap]
  );

  async function handleStartListQuiz() {
    if (notebookTuples.length === 0 || launchingQuiz) return;
    setLaunchingQuiz(true);
    try {
      const picked = notebookTuples.slice(0, 20);
      const words = await Promise.all(picked.map(([id, , , , unit]) => findWordById(activeBook, id, unit)));
      const validWords = words.filter((w): w is VocabWord => Boolean(w));
      const label =
        tab === 'mistakes'
          ? `${activeBook.shortTitle} · 错词测验`
          : tab === 'favorites'
            ? `${activeBook.shortTitle} · 收藏测验`
            : `${activeBook.shortTitle} · 熟词生义测验`;
      if (validWords.length > 0) {
        onStartQuiz(validWords, label);
      }
    } finally {
      setLaunchingQuiz(false);
    }
  }

  async function handleOpenById(wordId: string, unitHint?: number) {
    const word = await findWordById(activeBook, wordId, unitHint);
    if (word) onOpenWord(word);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">词书与生词本</h1>
        <div className="flex flex-wrap items-center gap-2">
          {offlineStatus?.isComplete ? (
            <span className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--ok)]/30 bg-[var(--ok)]/10 px-3 py-1.5 text-xs font-medium text-[var(--ok)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              已离线可用
            </span>
          ) : (
            <button
              type="button"
              disabled={downloadingBook}
              onClick={() => void handleDownloadActiveBook()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-60"
            >
              {downloadingBook ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" aria-hidden="true" />
                  <span className="tabular-nums">
                    正在缓存 {downloadProgress?.done ?? 0}/{downloadProgress?.total ?? activeBook.units.length + 1}
                  </span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  离线缓存整本
                </>
              )}
            </button>
          )}
          {onGoToToday && (
            <button
              type="button"
              onClick={onGoToToday}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
            >
              去背「{activeBook.shortTitle}」
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {offlineMsg && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--ink-soft)]"
        >
          {offlineMsg}
        </div>
      )}

      {/* Prominent Top Search Box (Freshman UX #7) */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索单词、汉字或释义…"
          className="min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-base text-[var(--ink)] placeholder:text-[var(--muted)] sm:text-sm"
        />
      </div>

      {/* Stage Filter Tabs + Balanced Book Grid (hidden while typing search query) */}
      {!query.trim() && (
      <section className="space-y-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="词书学段分类">
          {STAGE_TABS.map((st) => {
            const active = selectedStage === st.id;
            const count = books.filter((b) => (b.stage ?? 'senior') === st.id).length;
            return (
              <button
                key={st.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedStage(st.id)}
                className={`min-h-[44px] shrink-0 rounded-xl border px-3.5 py-2 text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.985] ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
                }`}
              >
                {st.label}
                <span className="ml-1.5 text-xs opacity-70 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        <div className={`grid gap-3 ${stageBooks.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : stageBooks.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          {stageBooks.map((book) => {
            const active = book.id === activeBook.id;
            const learnedInBook = learnedCountByBook[book.id] ?? 0;
            const sharedWithActive = !active ? (book.overlaps?.[activeBook.id] ?? 0) : 0;
            const sharedPct =
              sharedWithActive > 0
                ? Math.round((sharedWithActive * 100) / Math.max(1, book.wordCount))
                : 0;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => onSwitchBook(book.id)}
                className={`flex flex-col items-start rounded-2xl border p-4 text-left shadow-[var(--shadow-card)] transition-[transform,background-color,border-color] duration-150 ease-out active:scale-[0.985] ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--raised)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--raised)] font-serif-display text-sm font-semibold text-[var(--ink)]">
                    {book.coverMark}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {active && (
                      <span className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-xs font-medium text-[var(--accent-ink)]">
                        在学
                      </span>
                    )}
                    <span className="text-xs text-[var(--muted)] tabular-nums">{book.wordCount} 词</span>
                  </div>
                </div>
                <div className="mt-3 text-sm font-semibold text-[var(--ink)]">{book.title}</div>
                <div className="mt-1 space-y-0.5 text-[11px] leading-snug text-[var(--muted)] tabular-nums">
                  <div>已学 {learnedInBook} 词</div>
                  {sharedWithActive > 0 && (
                    <div>与当前重叠 {sharedWithActive} 词（{sharedPct}%）</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {(selectedStage === 'cambridge' ||
          ['cambridge_pet', 'cambridge_ielts', 'ielts', 'toefl'].includes(activeBook.id)) && (
          <p className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
            声明：剑桥（Cambridge / KET / PET）、雅思（IELTS）、托福（TOEFL）均为各自权利方商标。拾词为独立学习工具，与任何官方考试机构无关联。
          </p>
        )}
      </section>
      )}

      {/* Sub-tabs */}
      <section className="space-y-3">
        {!query.trim() && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('units')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'units'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              按单元浏览
            </button>
            <button
              type="button"
              onClick={() => setTab('favorites')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
                tab === 'favorites'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              收藏本 ({favoriteCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('mistakes')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
                tab === 'mistakes'
                  ? 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
              }`}
            >
              <AlertCircle className="h-3.5 w-3.5" />
              错词本 ({mistakeCount})
            </button>
            {activeBook.subject === 'english' && secondaryTuples.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('secondary')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
                  tab === 'secondary'
                    ? 'border-[var(--amber)] bg-[var(--amber)]/10 text-[var(--amber)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                熟词生义 ({secondaryTuples.length})
              </button>
            )}
            {tab !== 'units' && notebookTuples.length > 0 && (
              <button
                type="button"
                disabled={launchingQuiz}
                onClick={() => void handleStartListQuiz()}
                className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 py-1.5 text-xs font-medium text-[var(--cta-ink)] transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {launchingQuiz ? '准备中…' : '测验本组词'}
              </button>
            )}
          </div>
        )}

        {/* Unit chips */}
        {!query.trim() && tab === 'units' && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {activeBook.units.map((u) => {
              const active = u.id === selectedUnitId;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelectedUnitId(u.id)}
                  className={`min-h-[44px] shrink-0 rounded-lg border px-3 py-1.5 text-xs transition-colors tabular-nums ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                      : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                  }`}
                >
                  {u.title} ({u.count})
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Word List */}
      <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
        {query.trim() ? (
          loadingIndex ? (
            <div role="status" aria-live="polite" className="flex items-center justify-center gap-2.5 p-10 text-sm text-[var(--ink-soft)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>正在加载词书…</span>
            </div>
          ) : indexError ? (
            <div className="p-10 text-center text-sm text-[var(--warn)]">{indexError}</div>
          ) : searchResults.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--muted)]">未找到匹配的词条</div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {searchResults.map(([id, wordText, ipa, meaning, unit]) => {
                const fav = Boolean(vocabBookMap.get(id)?.isFavorite);
                const prog = progressMap.get(id);
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--raised)]"
                  >
                    <button
                      type="button"
                      onClick={() => void handleOpenById(id, unit)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-serif-display text-base font-semibold text-[var(--ink)]">
                          {wordText}
                        </span>
                        {ipa && <span className="font-mono text-xs text-[var(--muted)]">{ipa}</span>}
                        {prog && (
                          <span className="rounded bg-[var(--raised)] px-1.5 py-0.5 text-[11px] text-[var(--ink-soft)]">
                            {prog.state === 'mastered' ? '已掌握' : '学习中'}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--ink-soft)]">{meaning}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleFavorite(id)}
                      aria-label={fav ? '取消收藏' : '收藏'}
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
                        fav ? 'text-[var(--accent)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${fav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          )
        ) : tab !== 'units' ? (
          loadingIndex ? (
            <div role="status" aria-live="polite" className="flex items-center justify-center gap-2.5 p-10 text-sm text-[var(--ink-soft)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>正在加载词书…</span>
            </div>
          ) : notebookTuples.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--muted)]">
              {tab === 'favorites'
                ? '当前词书还没有收藏的词条'
                : tab === 'mistakes'
                  ? '当前词书暂无错词，继续保持'
                  : '当前词书暂无熟词生义专题条目'}
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {notebookTuples.map(([id, wordText, ipa, meaning, unit]) => {
                const entry = vocabBookMap.get(id);
                const fav = Boolean(entry?.isFavorite);
                const sec = tab === 'secondary' ? secondaryMap[wordText.trim().toLowerCase()] : undefined;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--raised)]"
                  >
                    <button
                      type="button"
                      onClick={() => void handleOpenById(id, unit)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="font-serif-display text-base font-semibold text-[var(--ink)]">
                          {wordText}
                        </span>
                        {ipa && <span className="font-mono text-xs text-[var(--muted)]">{ipa}</span>}
                        {tab === 'mistakes' && entry && (
                          <span className="text-xs text-[var(--warn)] tabular-nums">
                            错 {entry.mistakeCount} 次
                          </span>
                        )}
                        {sec && (
                          <span className="rounded border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--amber)]">
                            生义
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--ink-soft)]">
                        {sec ? `考场生义：${sec.secondaryMeaning}（熟义：${sec.commonMeaning}）` : meaning}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleFavorite(id)}
                      aria-label={fav ? '取消收藏' : '收藏'}
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
                        fav ? 'text-[var(--accent)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${fav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          )
        ) : shardError ? (
          <div className="space-y-3 p-10 text-center">
            <p className="text-sm text-[var(--warn)]">{shardError}</p>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="min-h-[44px] rounded-xl border border-[var(--line-strong)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              重新加载
            </button>
          </div>
        ) : loadingShard || !shard ? (
          <div role="status" aria-live="polite" className="flex items-center justify-center gap-2.5 p-12 text-sm text-[var(--ink-soft)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
            <span>正在加载词书…</span>
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {shard.words.slice(0, 120).map((word) => {
              const fav = Boolean(vocabBookMap.get(word.id)?.isFavorite);
              const prog = progressMap.get(word.id);
              return (
                <div
                  key={word.id}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--raised)]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenWord(word)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-serif-display text-base font-semibold text-[var(--ink)]">
                        {word.word}
                      </span>
                      {word.ipa && <span className="font-mono text-xs text-[var(--muted)]">{word.ipa}</span>}
                      {word.pos && (
                        <span className="text-xs text-[var(--muted)]">{word.pos}</span>
                      )}
                      {word.subject === 'wenyan' && getWordReviewStatus(word) === 'unreviewed' && (
                        <span className="rounded border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--amber)]">
                          待审核
                        </span>
                      )}
                      {prog && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] ${
                            prog.state === 'mastered'
                              ? 'bg-[var(--ok)]/15 text-[var(--ok)]'
                              : 'bg-[var(--raised)] text-[var(--ink-soft)]'
                          }`}
                        >
                          {prog.state === 'mastered' ? '已掌握' : `间隔 ${prog.intervalDays} 天`}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--ink-soft)]">
                      {(word.coreMeanings.length ? word.coreMeanings : word.meanings.slice(0, 2)).join('；')}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onToggleFavorite(word.id)}
                    aria-label={fav ? '取消收藏' : '收藏'}
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      fav ? 'text-[var(--accent)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${fav ? 'fill-current' : ''}`} />
                  </button>
                </div>
              );
            })}
            {shard.words.length > 120 && (
              <div className="px-4 py-3 text-center text-xs text-[var(--muted)]">
                当前单元共 {shard.words.length} 词，顶部搜索框可秒查全部词条
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
