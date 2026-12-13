import fs from 'node:fs';
import path from 'node:path';
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { ShiciDatabase } from '../../db/database';
import { getSecondaryMeaning } from '../secondaryMeanings';
import type { SecondaryMeaningEntry } from '../../types/vocab';

const MUST_HAVE_WORDS = [
  'address',
  'cover',
  'course',
  'develop',
  'digest',
  'observe',
  'promise',
  'spare',
  'stand',
  'subject',
  'minute',
  'novel',
  'spring',
  'desert',
  'attend',
  'appreciate',
  'count',
  'deliver',
  'drive',
  'escape'
];

describe('Gaokao high-frequency secondary meanings dataset', () => {
  it('contains 150-250 valid entries matching gaokao.json and includes all key exam words', () => {
    const root = path.resolve(__dirname, '../../..');
    const gaokaoRaw = JSON.parse(
      fs.readFileSync(path.join(root, 'data/books/gaokao.json'), 'utf8')
    ) as { word: string }[] | { words: { word: string }[] };
    const gaokaoSet = new Set(
      (Array.isArray(gaokaoRaw) ? gaokaoRaw : gaokaoRaw.words).map((w) => w.word.toLowerCase())
    );

    const secMap = JSON.parse(
      fs.readFileSync(path.join(root, 'public/data/gaokao-secondary-meanings.json'), 'utf8')
    ) as Record<string, SecondaryMeaningEntry>;

    const keys = Object.keys(secMap);
    expect(keys.length).toBeGreaterThanOrEqual(150);
    expect(keys.length).toBeLessThanOrEqual(250);

    for (const key of MUST_HAVE_WORDS) {
      expect(secMap[key], `Missing required word: ${key}`).toBeDefined();
    }

    for (const [k, entry] of Object.entries(secMap)) {
      expect(gaokaoSet.has(k), `Key ${k} not present in gaokao.json`).toBe(true);
      expect(entry.word).toBe(k);
      expect(entry.commonMeaning.trim().length).toBeGreaterThan(0);
      expect(entry.secondaryMeaning.trim().length).toBeGreaterThan(0);
      expect(entry.examExample.trim().length).toBeGreaterThan(0);
    }
  });

  it('matches secondary meanings case-insensitively from IndexedDB cache', async () => {
    const testDb = new ShiciDatabase(`shici_sec_${Math.random().toString(36).slice(2)}`);
    await testDb.open();
    const root = path.resolve(__dirname, '../../..');
    const secMap = JSON.parse(
      fs.readFileSync(path.join(root, 'public/data/gaokao-secondary-meanings.json'), 'utf8')
    ) as Record<string, SecondaryMeaningEntry>;
    await testDb.appMeta.put({ key: 'gaokaoSecondaryMeaningsCache', value: secMap });

    const matched = await getSecondaryMeaning('  Address ', testDb);
    expect(matched).not.toBeNull();
    expect(matched?.secondaryMeaning).toContain('设法解决');
    expect(await getSecondaryMeaning('nonexistentwordxyz', testDb)).toBeNull();
    testDb.close();
  });
});
