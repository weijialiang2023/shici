import { describe, expect, it } from 'vitest';
import {
  buildTodayQueueData,
  computeDaysSinceLastStudy,
  pickRoleplayChallengeWords
} from '../queueBuilder';
import type {
  BookMeta,
  SearchTuple,
  StudyLog,
  UnitShard,
  VocabBookEntry,
  VocabWord,
  WordProgress
} from '../../types/vocab';

function makeWord(id: string, word = id, meaning = `${id}的意思`): VocabWord {
  return {
    id,
    word,
    subject: 'english',
    ipa: `/${word}/`,
    pos: 'v.',
    meanings: [meaning],
    coreMeanings: [meaning],
    extendedMeanings: [],
    unit: 1,
    example: `Example with ${word}.`,
    translation: `例句 ${word}`,
    collocations: [],
    family: '',
    tip: '',
    level: 2,
    category: 'core'
  };
}

function makeProgress(wordId: string, overrides: Partial<WordProgress> = {}): WordProgress {
  return {
    wordId,
    bookId: 'gaokao',
    state: 'review',
    reps: 1,
    lapses: 0,
    easeFactor: 2.5,
    intervalDays: 1,
    dueAt: '2026-01-01T00:00:00.000Z',
    lastReviewedAt: '2025-12-31T00:00:00.000Z',
    updatedAt: '2025-12-31T00:00:00.000Z',
    dirty: 0,
    ...overrides
  };
}

const mockBook: BookMeta = {
  id: 'gaokao',
  title: '高考英语核心 3500',
  shortTitle: '高考 3500',
  subject: 'english',
  tier: 'core',
  stage: 'senior',
  category: 'senior',
  coverMark: '高',
  description: '',
  wordCount: 6,
  searchIndex: 'data/search/gaokao.json',
  units: [
    { id: 1, title: 'Unit 1', subtitle: '', count: 6, shard: 'data/shards/gaokao/u1.json' }
  ]
};

describe('queueBuilder helpers', () => {
  it('computeDaysSinceLastStudy returns null for 0-1 day gap and exact days for >=2', () => {
    const now = new Date('2026-12-28T10:00:00.000Z');
    const makeLog = (dateKey: string, count = 5): StudyLog => ({
      dateKey,
      learnedCount: count,
      reviewedCount: 0,
      againCount: 0,
      hardCount: 0,
      goodCount: count,
      easyCount: 0,
      seconds: 30,
      updatedAt: now.toISOString(),
      dirty: 0
    });

    expect(computeDaysSinceLastStudy([], now)).toBeNull();
    expect(computeDaysSinceLastStudy([makeLog('2026-12-27')], now)).toBeNull();
    expect(computeDaysSinceLastStudy([makeLog('2026-12-28')], now)).toBeNull();
    expect(computeDaysSinceLastStudy([makeLog('2026-12-25')], now)).toBe(3);
    expect(computeDaysSinceLastStudy([makeLog('2026-12-20'), makeLog('2026-12-26', 0)], now)).toBe(8);
  });

  it('pickRoleplayChallengeWords prioritizes seed > mistake/recent English > queue and skips wy_*', () => {
    const vocabBookMap = new Map<string, VocabBookEntry>([
      [
        'hesitate',
        {
          wordId: 'hesitate',
          bookId: 'gaokao',
          isFavorite: false,
          isMistake: true,
          mistakeCount: 2,
          note: '',
          updatedAt: '2026-12-20T00:00:00Z',
          dirty: 0
        }
      ]
    ]);
    const picked = pickRoleplayChallengeWords({
      seedWords: ['abandon'],
      progressList: [
        makeProgress('wy_bing', { bookId: 'curated' }),
        makeProgress('adapt', { lastReviewedAt: '2026-12-27T00:00:00Z' }),
        makeProgress('hesitate', { lastReviewedAt: '2026-12-20T00:00:00Z' })
      ],
      vocabBookMap,
      queue: [
        { word: makeWord('benefit'), progress: null, kind: 'new' },
        { word: makeWord('concern'), progress: null, kind: 'new' }
      ],
      limit: 4
    });

    expect(picked).toEqual(['abandon', 'hesitate', 'adapt', 'benefit']);
  });

  it('buildTodayQueueData prioritizes due reviews, throttles new words under backlog, and handles expression packs', async () => {
    const words = ['abandon', 'ability', 'absorb', 'accept', 'access', 'adapt'].map((w) => makeWord(w));
    const shard: UnitShard = { bookId: 'gaokao', unitId: 1, title: 'Unit 1', subtitle: '', words };
    const tuples: SearchTuple[] = words.map((w) => [w.id, w.word, w.ipa, w.meanings[0], 1]);
    const deps = {
      loadSearchIndex: async () => tuples,
      loadUnitShard: async () => shard,
      findWordById: async (_b: BookMeta, id: string) => words.find((w) => w.id === id) ?? null,
      loadExamExpressionPack: async () => [makeWord('expr_1', 'make a difference', '产生影响')],
      loadSecondaryMeaningsMap: async () => ({}),
      loadVocabBands: async () => null
    };

    const res = await buildTodayQueueData({
      book: mockBook,
      currentProgress: [makeProgress('abandon'), makeProgress('ability')],
      goal: 6,
      reviewCap: 1,
      now: new Date('2026-12-28T00:00:00.000Z'),
      deps
    });

    expect(res.deferredDueCount).toBe(1);
    expect(res.newCountThrottled).toBe(true);
    expect(res.items.filter((i) => i.kind === 'review')).toHaveLength(1);
    expect(res.items.filter((i) => i.kind === 'new')).toHaveLength(0);
    expect(res.items[0].kind).toBe('review');

    const exprRes = await buildTodayQueueData({
      book: mockBook,
      currentProgress: [],
      goal: 5,
      reviewCap: 60,
      examModeId: 'writing',
      now: new Date('2026-12-28T00:00:00.000Z'),
      deps
    });
    expect(exprRes.items).toHaveLength(1);
    expect(exprRes.items[0].word.word).toBe('make a difference');
  });

  it('buildTodayQueueData mixes grade-target words ~1:1 with non-target words', async () => {
    const words = [
      makeWord('abandon'),
      makeWord('adapt'),
      makeWord('approach'),
      makeWord('zebra'),
      makeWord('yacht'),
      makeWord('quartz')
    ];
    const shard: UnitShard = { bookId: 'gaokao', unitId: 1, title: 'Unit 1', subtitle: '', words };
    const tuples: SearchTuple[] = words.map((w) => [w.id, w.word, w.ipa, w.meanings[0], 1]);
    const res = await buildTodayQueueData({
      book: mockBook,
      currentProgress: [],
      goal: 6,
      reviewCap: 60,
      gradeLevel: 'g1a',
      now: new Date('2026-12-28T00:00:00.000Z'),
      deps: {
        loadSearchIndex: async () => tuples,
        loadUnitShard: async () => shard,
        findWordById: async (_b, id) => words.find((w) => w.id === id) ?? null,
        loadVocabBands: async () => null
      }
    });

    expect(res.items).toHaveLength(6);
    const targetCount = res.items.filter((i) => i.gradeMatch).length;
    expect(targetCount).toBeGreaterThanOrEqual(1);
    expect(targetCount).toBeLessThanOrEqual(4);
  });
});
