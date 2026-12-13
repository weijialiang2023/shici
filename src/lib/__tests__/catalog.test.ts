import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { UnitShard, VocabManifest } from '../../types/vocab';

describe('11-book cross-stage vocabulary catalog', () => {
  it('contains all 11 books across 4 stages with valid shards and non-empty words', () => {
    const root = path.resolve(__dirname, '../../..');
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, 'public/data/manifest.json'), 'utf8')
    ) as VocabManifest;

    expect(manifest.books).toHaveLength(11);

    const stages = new Set(manifest.books.map((b) => b.stage));
    expect(stages).toEqual(new Set(['junior', 'senior', 'cambridge', 'university']));

    for (const book of manifest.books) {
      expect(book.wordCount).toBeGreaterThan(0);
      expect(book.units.length).toBeGreaterThan(0);
      expect(fs.existsSync(path.join(root, 'public', book.searchIndex))).toBe(true);

      let shardSum = 0;
      for (const u of book.units) {
        const shardPath = path.join(root, 'public', u.shard);
        expect(fs.existsSync(shardPath), `Missing shard ${u.shard}`).toBe(true);
        const shard = JSON.parse(fs.readFileSync(shardPath, 'utf8')) as UnitShard;
        expect(shard.words).toHaveLength(u.count);
        for (const w of shard.words) {
          expect(w.id.length).toBeGreaterThan(0);
          expect(w.word.length).toBeGreaterThan(0);
          expect(w.meanings.length).toBeGreaterThan(0);
        }
        shardSum += shard.words.length;
      }
      expect(shardSum).toBe(book.wordCount);
    }
  });
});
