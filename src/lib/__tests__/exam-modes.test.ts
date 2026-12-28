import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  convertPackItemToVocabWord,
  getExamModesForBook,
  getPriorityCandidateTuples,
  hydrateExamModePriority,
  rankBookWordsForExamMode,
  resolveExamMode
} from '../examModes';
import type { ExamPackItem, SearchTuple, VocabManifest, VocabWord } from '../../types/vocab';

const ROOT = path.resolve(__dirname, '../../..');

describe('book-specific exam question-type modes', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/data/manifest.json'), 'utf8')
  ) as VocabManifest;

  const examPacks = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/data/exam-packs.json'), 'utf8')
  ) as Record<string, ExamPackItem[]>;

  it('defines all + 3 tailored exam modes for every book in manifest', async () => {
    expect(manifest.books.length).toBe(11);
    for (const book of manifest.books) {
      const modes = getExamModesForBook(book);
      expect(modes.length).toBe(4);
      expect(modes[0].id).toBe('all');
      expect(modes[0].kind).toBe('all');

      const seenIds = new Set<string>();
      for (const m of modes) {
        expect(seenIds.has(m.id)).toBe(false);
        seenIds.add(m.id);
        expect(m.label.trim().length).toBeGreaterThan(0);
        if (m.kind === 'priority') {
          expect(m.priorityListKey).toBeTruthy();
          const hydrated = await hydrateExamModePriority(m);
          expect(hydrated.priorityWords && hydrated.priorityWords.length).toBeGreaterThan(0);
        }
        if (m.kind === 'expression') {
          expect(m.packKey).toBeTruthy();
          expect(examPacks[m.packKey!]).toBeDefined();
          expect(examPacks[m.packKey!].length).toBeGreaterThanOrEqual(20);
        }
      }
    }
  });

  it('has valid non-empty fields and unique ids across all exam-packs.json packs', () => {
    const packKeys = Object.keys(examPacks);
    expect(packKeys.length).toBeGreaterThanOrEqual(7);
    const seenIds = new Set<string>();
    for (const key of packKeys) {
      const items = examPacks[key];
      expect(items.length).toBeGreaterThanOrEqual(20);
      for (const item of items) {
        expect(seenIds.has(item.id)).toBe(false);
        seenIds.add(item.id);
        expect(item.expression.trim().length).toBeGreaterThan(0);
        expect(item.usageTag.trim().length).toBeGreaterThan(0);
        expect(item.meaning.trim().length).toBeGreaterThan(0);
        expect(item.example.trim().length).toBeGreaterThan(0);
        expect(item.translation.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('prioritizes gaokao cloze & reading words ahead of everyday concrete nouns', async () => {
    const gaokao = manifest.books.find((b) => b.id === 'gaokao')!;
    const clozeMode = await hydrateExamModePriority(resolveExamMode(gaokao, 'cloze'));

    const sampleWords: VocabWord[] = [
      {
        id: 'cabbage',
        word: 'cabbage',
        subject: 'english',
        ipa: '/ˈkæbɪdʒ/',
        pos: 'n.',
        meanings: ['卷心菜'],
        coreMeanings: ['卷心菜'],
        extendedMeanings: [],
        unit: 2,
        example: '',
        translation: '',
        collocations: [],
        family: '',
        tip: '',
        level: 1,
        category: ''
      },
      {
        id: 'hesitate',
        word: 'hesitate',
        subject: 'english',
        ipa: '/ˈhezɪteɪt/',
        pos: 'v.',
        meanings: ['犹豫'],
        coreMeanings: ['犹豫'],
        extendedMeanings: [],
        unit: 4,
        example: '',
        translation: '',
        collocations: ['without hesitation'],
        family: '',
        tip: '',
        level: 2,
        category: ''
      }
    ];

    const ranked = rankBookWordsForExamMode(sampleWords, clozeMode);
    expect(ranked[0].word).toBe('hesitate');

    const tuples: SearchTuple[] = [
      ['cabbage', 'cabbage', '', '卷心菜', 2],
      ['abandon', 'abandon', '', '放弃', 1]
    ];
    const rankedTuples = getPriorityCandidateTuples(tuples, clozeMode);
    expect(rankedTuples[0][1]).toBe('abandon');
  });

  it('prioritizes wenyan tongjia & multi-pronunciation words for tongjia mode and converts expression items cleanly', async () => {
    const curated = manifest.books.find((b) => b.id === 'curated')!;
    const tongjiaMode = await hydrateExamModePriority(resolveExamMode(curated, 'tongjia'));

    const wenyanWords: VocabWord[] = [
      {
        id: 'wy_plain',
        word: '山',
        subject: 'wenyan',
        ipa: 'shān',
        pos: '核心实词',
        meanings: ['山岳'],
        coreMeanings: ['山岳'],
        extendedMeanings: [],
        unit: 1,
        example: '',
        translation: '',
        collocations: [],
        family: '',
        tip: '',
        level: 2,
        category: 'core',
        grammarTags: ['核心实词']
      },
      {
        id: 'wy_倍',
        word: '倍',
        subject: 'wenyan',
        ipa: 'bèi',
        pos: '核心实词',
        meanings: ['加倍', '同“背”，违背'],
        coreMeanings: ['加倍', '同“背”，违背'],
        extendedMeanings: [],
        unit: 1,
        example: '',
        translation: '',
        collocations: [],
        family: '',
        tip: '',
        level: 3,
        category: 'core',
        grammarTags: ['通假字', '一词多义']
      }
    ];

    const ranked = rankBookWordsForExamMode(wenyanWords, tongjiaMode);
    expect(ranked[0].word).toBe('倍');

    const packItem = examPacks.gaokao_writing[0];
    const converted = convertPackItemToVocabWord(packItem, 'english');
    expect(converted.category).toBe('expression');
    expect(converted.word).toBe(packItem.expression);
    expect(converted.pos).toBe(packItem.usageTag);
    expect(converted.meanings).toEqual([packItem.meaning]);
  });
});
