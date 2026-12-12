import { db, type ShiciDatabase } from '../db/database';
import type { BookMeta, SearchTuple, UnitShard, VocabManifest, VocabWord } from '../types/vocab';

let manifestPromise: Promise<VocabManifest> | null = null;
const shardMemCache = new Map<string, UnitShard>();
const searchMemCache = new Map<string, SearchTuple[]>();

function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.replace(/^\.?\//, '');
  return `${normalizedBase}${cleanRel}`;
}

export async function loadManifest(): Promise<VocabManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch(assetUrl('data/manifest.json'))
      .then((res) => {
        if (!res.ok) throw new Error(`Manifest load failed: ${res.status}`);
        return res.json() as Promise<VocabManifest>;
      })
      .catch((err) => {
        manifestPromise = null;
        throw err;
      });
  }
  return manifestPromise;
}

export async function loadUnitShard(
  book: BookMeta,
  unitId: number,
  database: ShiciDatabase = db
): Promise<UnitShard> {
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

  const res = await fetch(assetUrl(unitMeta.shard));
  if (!res.ok) throw new Error(`Shard load failed: ${unitMeta.shard}`);
  const shard = (await res.json()) as UnitShard;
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

export async function loadSearchIndex(book: BookMeta): Promise<SearchTuple[]> {
  const mem = searchMemCache.get(book.id);
  if (mem) return mem;
  const res = await fetch(assetUrl(book.searchIndex));
  if (!res.ok) throw new Error(`Search index load failed: ${book.searchIndex}`);
  const list = (await res.json()) as SearchTuple[];
  searchMemCache.set(book.id, list);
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
  const index = await loadSearchIndex(book);
  const tuple = index.find((item) => item[0] === wordId);
  if (!tuple) return null;
  const shard = await loadUnitShard(book, tuple[4], database);
  return shard.words.find((w) => w.id === wordId) ?? null;
}
