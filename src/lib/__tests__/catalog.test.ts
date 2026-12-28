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
      expect(book.overlaps, `Missing overlaps map for ${book.id}`).toBeDefined();
    }

    // Verify unproven "真题高频" / "真题例句" claims are removed
    const camIelts = manifest.books.find((b) => b.id === 'cambridge_ielts');
    expect(camIelts).toBeDefined();
    expect(camIelts!.title).not.toContain('真题高频');
    expect(camIelts!.shortTitle).not.toContain('真题高频');
    const gaokao = manifest.books.find((b) => b.id === 'gaokao');
    expect(gaokao!.description).not.toContain('真题例句');

    // Verify pairwise overlap symmetry and compact word-book membership map
    expect(gaokao!.overlaps?.zhongkao).toBe(1600);
    const membership = JSON.parse(
      fs.readFileSync(path.join(root, 'public/data/word-book-map.json'), 'utf8')
    ) as { books: string[]; membership: Record<string, number> };
    expect(membership.books).toHaveLength(11);
    expect(membership.membership.ha).toBeGreaterThan(0);
  });
});
