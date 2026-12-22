import { db, type ShiciDatabase } from '../db/database';
import type { SecondaryMeaningEntry } from '../types/vocab';

const CACHE_META_KEY = 'gaokaoSecondaryMeaningsCache';

let memCache: Record<string, SecondaryMeaningEntry> | null = null;
let loadPromise: Promise<Record<string, SecondaryMeaningEntry>> | null = null;

function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.replace(/^\.?\//, '');
  return `${normalizedBase}${cleanRel}`;
}

export async function loadSecondaryMeaningsMap(
  database: ShiciDatabase = db
): Promise<Record<string, SecondaryMeaningEntry>> {
  if (memCache) return memCache;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const cached = await database.appMeta.get(CACHE_META_KEY);
      if (cached?.value && typeof cached.value === 'object') {
        const map = cached.value as Record<string, SecondaryMeaningEntry>;
        if (Object.keys(map).length > 0) {
          memCache = map;
          return map;
        }
      }
    } catch {
      // ignore IndexedDB cache read failure
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      loadPromise = null;
      return {};
    }

    try {
      const res = await fetch(assetUrl('data/gaokao-secondary-meanings.json'));
      if (!res.ok) return {};
      const data = (await res.json()) as Record<string, SecondaryMeaningEntry>;
      if (data && typeof data === 'object') {
        memCache = data;
        try {
          await database.appMeta.put({ key: CACHE_META_KEY, value: data });
        } catch {
          // non-fatal
        }
        return data;
      }
      return {};
    } catch {
      return {};
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

export async function getSecondaryMeaning(
  word: string,
  database: ShiciDatabase = db
): Promise<SecondaryMeaningEntry | null> {
  const key = word.trim().toLowerCase();
  if (!key) return null;
  const map = await loadSecondaryMeaningsMap(database);
  return map[key] ?? null;
}
