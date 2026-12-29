import { db, type ShiciDatabase } from '../db/database';
import type { BookMeta } from '../types/vocab';
import { loadAllExamPacks } from './examModes';
import { loadSecondaryMeaningsMap } from './secondaryMeanings';
import { loadSearchIndex, loadUnitShard, loadWordBookMembership } from './vocab';
import { loadWenyanEtymologyMap } from './etymology';

export interface OfflineBookStatus {
  bookId: string;
  cachedUnits: number;
  totalUnits: number;
  hasSearchIndex: boolean;
  isComplete: boolean;
}

export async function getBookOfflineStatus(
  book: BookMeta,
  database: ShiciDatabase = db
): Promise<OfflineBookStatus> {
  const unitKeys = book.units.map((u) => `${book.id}:${u.id}`);
  const searchKey = `search:${book.id}`;
  const [unitRows, searchRow] = await Promise.all([
    database.bookShards.bulkGet(unitKeys),
    database.bookShards.get(searchKey)
  ]);
  const cachedUnits = unitRows.filter((row) => Boolean(row?.data)).length;
  const hasSearchIndex = Boolean(searchRow?.data);
  const totalUnits = book.units.length;
  return {
    bookId: book.id,
    cachedUnits,
    totalUnits,
    hasSearchIndex,
    isComplete: totalUnits > 0 && hasSearchIndex && cachedUnits >= totalUnits
  };
}

export async function getAllBooksOfflineStatus(
  books: BookMeta[],
  database: ShiciDatabase = db
): Promise<Record<string, OfflineBookStatus>> {
  const entries = await Promise.all(
    books.map(async (b) => [b.id, await getBookOfflineStatus(b, database)] as const)
  );
  return Object.fromEntries(entries);
}

/**
 * Download an entire book (search index + all unit shards + auxiliary dataset)
 * into IndexedDB so it works 100% offline with zero network access.
 */
export async function downloadBookOffline(
  book: BookMeta,
  onProgress?: (done: number, total: number) => void,
  database: ShiciDatabase = db,
  concurrency = 4
): Promise<OfflineBookStatus> {
  const total = book.units.length + 1;
  let done = 0;

  await loadSearchIndex(book, database);
  done += 1;
  onProgress?.(done, total);

  const unitIds = book.units.map((u) => u.id);
  let cursor = 0;

  async function worker() {
    while (cursor < unitIds.length) {
      const idx = cursor;
      cursor += 1;
      const uid = unitIds[idx];
      await loadUnitShard(book, uid, database);
      done += 1;
      onProgress?.(done, total);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, unitIds.length)) }, worker);
  await Promise.all(workers);

  // Cache small auxiliary packs in best-effort mode (never fail core book download)
  await Promise.allSettled([
    loadAllExamPacks(database),
    loadWordBookMembership(),
    book.subject === 'english'
      ? loadSecondaryMeaningsMap(database)
      : loadWenyanEtymologyMap(database)
  ]);

  return getBookOfflineStatus(book, database);
}

export async function downloadAllBooksOffline(
  books: BookMeta[],
  onProgress?: (
    bookIndex: number,
    totalBooks: number,
    bookTitle: string,
    unitDone: number,
    unitTotal: number
  ) => void,
  database: ShiciDatabase = db
): Promise<{ completedBooks: number; failedBooks: string[] }> {
  let completedBooks = 0;
  const failedBooks: string[] = [];

  for (let i = 0; i < books.length; i += 1) {
    const book = books[i];
    try {
      const status = await downloadBookOffline(
        book,
        (done, total) => onProgress?.(i + 1, books.length, book.shortTitle, done, total),
        database
      );
      if (status.isComplete) completedBooks += 1;
      else failedBooks.push(book.shortTitle);
    } catch {
      failedBooks.push(book.shortTitle);
    }
  }

  return { completedBooks, failedBooks };
}

/**
 * Silent background prefetch for the active book's search index and first 3 units
 * so returning users can immediately study offline even without clicking download.
 */
export async function prefetchActiveBookEssentials(
  book: BookMeta,
  database: ShiciDatabase = db
): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await loadSearchIndex(book, database);
    const firstUnits = book.units.slice(0, 3);
    for (const u of firstUnits) {
      await loadUnitShard(book, u.id, database);
    }
    await Promise.allSettled([
      book.subject === 'english'
        ? loadSecondaryMeaningsMap(database)
        : loadWenyanEtymologyMap(database),
      loadWordBookMembership()
    ]);
  } catch {
    // Silent best-effort prefetch
  }
}
