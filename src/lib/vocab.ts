import { db, type ShiciDatabase } from '../db/database';
import type {
  BookMeta,
  SearchTuple,
  UnitShard,
  VocabManifest,
  VocabWord,
  WordBookMembershipMap
} from '../types/vocab';

let manifestPromise: Promise<VocabManifest> | null = null;
let membershipPromise: Promise<WordBookMembershipMap | null> | null = null;
let cacheSyncPromise: Promise<void> | null = null;
const shardMemCache = new Map<string, UnitShard>();
const searchMemCache = new Map<string, SearchTuple[]>();

const CACHE_VERSION_KEY = 'vocabCacheVersion';
const CACHED_MANIFEST_KEY = 'cachedManifestV2';

function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.replace(/^\.?\//, '');
  return `${normalizedBase}${cleanRel}`;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Request failed (${res.status}): ${url}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function clearVocabMemoryCaches(): void {
  shardMemCache.clear();
  searchMemCache.clear();
}

async function syncReadOnlyShardVersion(version: string, database: ShiciDatabase = db): Promise<void> {
  if (!version) return;
  try {
    const row = await database.appMeta.get(CACHE_VERSION_KEY);
    if (row?.value === version) return;
    // Clear ONLY read-only static shard/dictionary caches; never touch wordProgress, vocabBook, studyLogs, or word_media
    await database.bookShards.clear();
    await database.appMeta.bulkDelete(['wenyanEtymologyCache', 'gaokaoSecondaryMeaningsCache']);
    await database.appMeta.put({ key: CACHE_VERSION_KEY, value: version });
    clearVocabMemoryCaches();
  } catch {
    // Non-fatal if IndexedDB is unavailable
  }
}

export async function loadManifest(database: ShiciDatabase = db): Promise<VocabManifest> {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        try {
          const fallback = await database.appMeta.get(CACHED_MANIFEST_KEY);
          if (fallback?.value && typeof fallback.value === 'object') {
            return fallback.value as VocabManifest;
          }
        } catch {
          // fall through to fetch (may be served by SW cache)
        }
      }

      try {
        const manifest = await fetchJsonWithTimeout<VocabManifest>(assetUrl('data/manifest.json'));
        cacheSyncPromise = syncReadOnlyShardVersion(manifest.generatedAt || manifest.version, database);
        await cacheSyncPromise;
        try {
          await database.appMeta.put({ key: CACHED_MANIFEST_KEY, value: manifest });
        } catch {
          // non-fatal
        }
        return manifest;
      } catch (err) {
        manifestPromise = null;
        try {
          const fallback = await database.appMeta.get(CACHED_MANIFEST_KEY);
          if (fallback?.value && typeof fallback.value === 'object') {
            return fallback.value as VocabManifest;
          }
        } catch {
          // ignore
        }
        throw err;
      }
    })();
  }
  return manifestPromise;
}

export async function loadWordBookMembership(): Promise<WordBookMembershipMap | null> {
  if (!membershipPromise) {
    membershipPromise = fetchJsonWithTimeout<WordBookMembershipMap>(assetUrl('data/word-book-map.json'))
      .catch(() => {
        membershipPromise = null;
        return null;
      });
  }
  return membershipPromise;
}

export async function loadUnitShard(
  book: BookMeta,
  unitId: number,
  database: ShiciDatabase = db
): Promise<UnitShard> {
  if (cacheSyncPromise) await cacheSyncPromise;
  const key = `${book.id}:${unitId}`;
  const mem = shardMemCache.get(key);
  if (mem) return mem;

  const cached = await database.bookShards.get(key);
  if (cached?.data) {
    shardMemCache.set(key, cached.data);
    return cached.data;
  }

  const unitMeta = book.units.find((u) => u.id === unitId) ?? book.units[0];
  if (!unitMeta) {
    return { bookId: book.id, unitId, title: `单元 ${unitId}`, subtitle: '', words: [] };
  }

  const shard = await fetchJsonWithTimeout<UnitShard>(assetUrl(unitMeta.shard));
  shardMemCache.set(key, shard);
  await database.bookShards.put({
    key,
    bookId: book.id,
    unitId,
    cachedAt: new Date().toISOString(),
    data: shard
  });
  return shard;
}

export async function loadSearchIndex(
  book: BookMeta,
  database: ShiciDatabase = db
): Promise<SearchTuple[]> {
  if (cacheSyncPromise) await cacheSyncPromise;
  const mem = searchMemCache.get(book.id);
  if (mem) return mem;

  const cacheKey = `search:${book.id}`;
  try {
    const cached = await database.bookShards.get(cacheKey);
    if (cached?.data && Array.isArray((cached.data as unknown as { words?: unknown }).words)) {
      const list = (cached.data as unknown as { words: SearchTuple[] }).words;
      searchMemCache.set(book.id, list);
      return list;
    }
  } catch {
    // ignore IndexedDB cache read error
  }

  const list = await fetchJsonWithTimeout<SearchTuple[]>(assetUrl(book.searchIndex));
  searchMemCache.set(book.id, list);
  try {
    await database.bookShards.put({
      key: cacheKey,
      bookId: book.id,
      unitId: -1,
      cachedAt: new Date().toISOString(),
      data: { bookId: book.id, unitId: -1, title: 'search', subtitle: '', words: list as unknown as VocabWord[] }
    });
  } catch {
    // non-fatal
  }
  return list;
}

export async function findWordById(
  book: BookMeta,
  wordId: string,
  unitHint?: number,
  database: ShiciDatabase = db
): Promise<VocabWord | null> {
  if (unitHint !== undefined) {
    const shard = await loadUnitShard(book, unitHint, database);
    const found = shard.words.find((w) => w.id === wordId);
    if (found) return found;
  }

  // Fast path: check already-cached unit shards in memory & Dexie before fetching full search index
  for (const [k, shard] of shardMemCache.entries()) {
    if (k.startsWith(`${book.id}:`)) {
      const found = shard.words.find((w) => w.id === wordId);
      if (found) return found;
    }
  }
  try {
    const cachedRows = await database.bookShards.where('bookId').equals(book.id).toArray();
    for (const row of cachedRows) {
      if (row.unitId > 0 && Array.isArray(row.data?.words)) {
        const found = row.data.words.find((w) => w.id === wordId);
        if (found) return found;
      }
    }
  } catch {
    // ignore
  }

  const index = await loadSearchIndex(book, database);
  const tuple = index.find((item) => item[0] === wordId);
  if (!tuple) return null;
  const shard = await loadUnitShard(book, tuple[4], database);
  return shard.words.find((w) => w.id === wordId) ?? null;
}
