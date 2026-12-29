import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShiciDatabase } from '../../db/database';
import type { BookMeta } from '../../types/vocab';
import { clearVocabMemoryCaches } from '../vocab';
import {
  downloadBookOffline,
  getAllBooksOfflineStatus,
  getBookOfflineStatus
} from '../offlinePacks';

const testBook: BookMeta = {
  id: 'offline_test',
  title: '离线测试词书',
  shortTitle: '测试词书',
  subject: 'english',
  tier: 'core',
  stage: 'senior',
  category: 'senior',
  coverMark: '测',
  description: '',
  wordCount: 2,
  searchIndex: 'data/search/offline_test.json',
  units: [
    { id: 1, title: 'U1', subtitle: '', count: 1, shard: 'data/shards/offline_test/u1.json' },
    { id: 2, title: 'U2', subtitle: '', count: 1, shard: 'data/shards/offline_test/u2.json' }
  ]
};

describe('offlinePacks manager', () => {
  let database: ShiciDatabase;

  beforeEach(() => {
    clearVocabMemoryCaches();
    database = new ShiciDatabase(`shici_offline_test_${Date.now()}_${Math.random()}`);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('search/offline_test.json')) {
          return {
            ok: true,
            json: async () => [
              ['w1', 'apple', '', '苹果', 1],
              ['w2', 'book', '', '书', 2]
            ]
          };
        }
        if (url.includes('u1.json')) {
          return {
            ok: true,
            json: async () => ({ bookId: 'offline_test', unitId: 1, title: 'U1', subtitle: '', words: [] })
          };
        }
        if (url.includes('u2.json')) {
          return {
            ok: true,
            json: async () => ({ bookId: 'offline_test', unitId: 2, title: 'U2', subtitle: '', words: [] })
          };
        }
        return { ok: true, json: async () => ({}) };
      })
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await database.delete();
  });

  it('tracks book offline status from empty to complete and reports progress', async () => {
    const initial = await getBookOfflineStatus(testBook, database);
    expect(initial.isComplete).toBe(false);
    expect(initial.cachedUnits).toBe(0);
    expect(initial.hasSearchIndex).toBe(false);

    const progressSteps: Array<[number, number]> = [];
    const finalStatus = await downloadBookOffline(
      testBook,
      (done, total) => progressSteps.push([done, total]),
      database,
      2
    );

    expect(finalStatus.isComplete).toBe(true);
    expect(finalStatus.cachedUnits).toBe(2);
    expect(finalStatus.hasSearchIndex).toBe(true);
    expect(progressSteps[progressSteps.length - 1]).toEqual([3, 3]);

    const map = await getAllBooksOfflineStatus([testBook], database);
    expect(map.offline_test.isComplete).toBe(true);
  });
});
