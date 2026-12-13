import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, BookOpen, ChevronDown, ChevronRight, ClipboardCheck, Search, Sparkles, Star } from 'lucide-react';
import type {
  BookMeta,
  SearchTuple,
  SecondaryMeaningEntry,
  UnitShard,
  VocabBookEntry,
  VocabWord,
  WordProgress
} from '../types/vocab';
import { findWordById, loadSearchIndex, loadUnitShard } from '../lib/vocab';
import { loadSecondaryMeaningsMap } from '../lib/secondaryMeanings';

interface LibraryPageProps {
  books: BookMeta[];
  activeBook: BookMeta;
  progressMap: Map<string, WordProgress>;
  vocabBookMap: Map<string, VocabBookEntry>;
  onSwitchBook: (bookId: string) => void;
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
  onToggleFavorite,
  onOpenWord,
  onStartQuiz
}: LibraryPageProps) {
  const [tab, setTab] = useState<'units' | 'favorites' | 'mistakes' | 'secondary'>('units');
  const [selectedUnitId, setSelectedUnitId] = useState<number>(activeBook.units[0]?.id ?? 1);
  const [shard, setShard] = useState<UnitShard | null>(null);
  const [searchIndex, setSearchIndex] = useState<SearchTuple[]>([]);
  const [secondaryMap, setSecondaryMap] = useState<Record<string, SecondaryMeaningEntry>>({});
  const [query, setQuery] = useState('');
  const [showExtensions, setShowExtensions] = useState(activeBook.tier === 'extension');
  const [loadingShard, setLoadingShard] = useState(false);
  const [launchingQuiz, setLaunchingQuiz] = useState(false);

  const coreBooks = useMemo(() => books.filter((b) => b.tier === 'core'), [books]);
  const extensionBooks = useMemo(() => books.filter((b) => b.tier === 'extension'), [books]);

  useEffect(() => {
    setSelectedUnitId(activeBook.units[0]?.id ?? 1);
    setQuery('');
    if (activeBook.subject !== 'english') {
      setTab((prev) => (prev === 'secondary' ? 'units' : prev));
    }
    if (activeBook.tier === 'extension') setShowExtensions(true);
    let cancelled = false;
    loadSearchIndex(activeBook)
      .then((idx) => {
        if (!cancelled) setSearchIndex(idx);
      })
      .catch(() => {
        if (!cancelled) setSearchIndex([]);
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
    setLoadingShard(true);
    loadUnitShard(activeBook, selectedUnitId)
      .then((data) => {
        if (!cancelled) setShard(data);
      })
      .finally(() => {
        if (!cancelled) setLoadingShard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBook, selectedUnitId]);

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
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">词书与生词本</h1>
        <p className="mt-1 text-sm text-[var(--ink-soft)]">
          切换英语与文言实词词书，按单元浏览或管理收藏与错词
        </p>
      </div>

      {/* Book Selector */}
      <section className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          {coreBooks.map((book) => {
            const active = book.id === activeBook.id;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => onSwitchBook(book.id)}
                className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--raised)]'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--raised)] font-serif-display text-sm font-semibold text-[var(--ink)]">
                    {book.coverMark}
                  </span>
                  <span className="text-xs text-[var(--muted)] tabular-nums">{book.wordCount} 词</span>
                </div>
                <div className="mt-3 text-sm font-semibold text-[var(--ink)]">{book.title}</div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                  {book.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Collapsible extension books so zero legacy words are lost */}
        {extensionBooks.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowExtensions((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)]"
            >
              {showExtensions ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              拓展英语词书（雅思 / 四级 / 六级，完整保留原词库）
            </button>
            {showExtensions && (
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                {extensionBooks.map((book) => {
                  const active = book.id === activeBook.id;
                  return (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => onSwitchBook(book.id)}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--raised)]'
                      }`}
                    >
                      <span className="text-sm font-medium text-[var(--ink)]">{book.title}</span>
                      <span className="text-xs text-[var(--muted)] tabular-nums">{book.wordCount} 词</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Search & Sub-tabs */}
      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`在「${activeBook.shortTitle}」中搜索单词、汉字或释义…`}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
        </div>

        {!query.trim() && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('units')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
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
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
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
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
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
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors tabular-nums ${
                  tab === 'secondary'
                    ? 'border-[var(--amber)] bg-[var(--amber)]/10 text-[var(--amber)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                熟词生义专题 ({secondaryTuples.length})
              </button>
            )}
            {tab !== 'units' && notebookTuples.length > 0 && (
              <button
                type="button"
                disabled={launchingQuiz}
                onClick={() => void handleStartListQuiz()}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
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
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs transition-colors tabular-nums ${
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
      <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
        {query.trim() ? (
          searchResults.length === 0 ? (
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
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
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
          notebookTuples.length === 0 ? (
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
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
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
        ) : loadingShard || !shard ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-[var(--raised)]" />
            ))}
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
