import { db, type ShiciDatabase } from '../db/database';
import type { WenyanEtymologyEntry } from '../types/vocab';

const CACHE_META_KEY = 'wenyanEtymologyCache';

let etymologyMemCache: Record<string, WenyanEtymologyEntry> | null = null;
let loadPromise: Promise<Record<string, WenyanEtymologyEntry>> | null = null;

function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.replace(/^\.?\//, '');
  return `${normalizedBase}${cleanRel}`;
}

export async function loadWenyanEtymologyMap(
  database: ShiciDatabase = db
): Promise<Record<string, WenyanEtymologyEntry>> {
  if (etymologyMemCache) return etymologyMemCache;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const cached = await database.appMeta.get(CACHE_META_KEY);
      if (cached?.value && typeof cached.value === 'object') {
        const map = cached.value as Record<string, WenyanEtymologyEntry>;
        if (Object.keys(map).length > 0) {
          etymologyMemCache = map;
          return map;
        }
      }
    } catch {
      // Ignore cache read error and fall back to network fetch
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      loadPromise = null;
      return {};
    }

    try {
      const res = await fetch(assetUrl('data/wenyan-etymology.json'));
      if (!res.ok) return {};
      const data = (await res.json()) as Record<string, WenyanEtymologyEntry>;
      if (data && typeof data === 'object') {
        etymologyMemCache = data;
        try {
          await database.appMeta.put({ key: CACHE_META_KEY, value: data });
        } catch {
          // Non-fatal if IndexedDB cache write fails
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

export async function getWenyanEtymology(
  char: string,
  database: ShiciDatabase = db
): Promise<WenyanEtymologyEntry | null> {
  const key = char.trim();
  if (!key) return null;
  const map = await loadWenyanEtymologyMap(database);
  return map[key] ?? null;
}
