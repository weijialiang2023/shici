import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { WenyanEtymologyEntry } from '../../types/vocab';

describe('Wenyan 120 etymology dataset', () => {
  it('covers all 120 curated Wenyan characters with valid extension trees', () => {
    const root = path.resolve(__dirname, '../../..');
    const curatedRaw = JSON.parse(
      fs.readFileSync(path.join(root, 'data/books/curated.json'), 'utf8')
    ) as { word: string }[] | { words: { word: string }[] };
    const curatedChars = (Array.isArray(curatedRaw) ? curatedRaw : curatedRaw.words).map((w) => w.word);

    const etymMap = JSON.parse(
      fs.readFileSync(path.join(root, 'public/data/wenyan-etymology.json'), 'utf8')
    ) as Record<string, WenyanEtymologyEntry>;

    expect(curatedChars).toHaveLength(120);
    expect(Object.keys(etymMap)).toHaveLength(120);

    for (const ch of curatedChars) {
      const entry = etymMap[ch];
      expect(entry, `Missing etymology for ${ch}`).toBeDefined();
      expect(entry.char).toBe(ch);
      expect(entry.originHint.length).toBeGreaterThan(0);
      expect(entry.originHint.length).toBeLessThanOrEqual(18);
      expect(entry.rootMeaning.trim().length).toBeGreaterThan(0);
      expect(entry.branches.length).toBeGreaterThanOrEqual(2);
      expect(entry.branches.length).toBeLessThanOrEqual(4);
      for (const branch of entry.branches) {
        expect(branch.link.trim().length).toBeGreaterThan(0);
        expect(branch.meaning.trim().length).toBeGreaterThan(0);
        expect(branch.example.trim().length).toBeGreaterThan(0);
      }
    }
  });
});
