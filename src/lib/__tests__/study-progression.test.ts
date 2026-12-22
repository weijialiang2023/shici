import { describe, expect, it } from 'vitest';
import {
  buildRecallWordOptions,
  buildWenyanContextQuestion,
  insertRequeueWithGap,
  resolveAdaptivePromptType
} from '../studyProgression';
import type { VocabWord, WordProgress } from '../../types/vocab';

const sampleEn: VocabWord = {
  id: 'abandon',
  word: 'abandon',
  subject: 'english',
  ipa: '/əˈbændən/',
  pos: 'v. / n.',
  meanings: ['放弃，中止', '遗弃，抛弃'],
  coreMeanings: ['放弃，中止', '遗弃，抛弃'],
  extendedMeanings: [],
  unit: 1,
  example: 'They had to abandon the car in the rain.',
  translation: '他们只好在雨中弃车。',
  collocations: [],
  family: '',
  tip: '',
  level: 2,
  category: 'core'
};

const sampleWy: VocabWord = {
  id: 'wy_安',
  word: '安',
  subject: 'wenyan',
  ipa: 'ān',
  pos: '核心实词',
  meanings: ['安逸，安乐', '怎么，哪里', '安定，安置'],
  coreMeanings: ['安逸，安乐', '怎么，哪里'],
  extendedMeanings: ['安定，安置'],
  unit: 1,
  example: '安得广厦千万间。',
  translation: '怎么才能得到千万间宽敞的大屋。',
  collocations: ['杜甫《茅屋为秋风所破歌》'],
  family: '',
  tip: '',
  level: 3,
  category: 'core',
  senseExamples: [
    { meaning: '安逸，安乐', example: '然后知生于忧患，而死于安乐也。', source: '《孟子》' },
    { meaning: '怎么，哪里', example: '安得广厦千万间。', source: '杜甫《茅屋为秋风所破歌》' }
  ]
};

describe('adaptive study progression & spaced requeue', () => {
  it('upgrades English prompt difficulty by reps and prioritizes context for Wenyan', () => {
    expect(resolveAdaptivePromptType(sampleEn, null)).toBe('en-meaning');
    expect(resolveAdaptivePromptType(sampleEn, { reps: 1, lapses: 0 })).toBe('en-recall-word');
    expect(resolveAdaptivePromptType(sampleEn, { reps: 2, lapses: 0 })).toBe('en-spelling');
    expect(resolveAdaptivePromptType(sampleEn, { reps: 1, lapses: 1 })).toBe('en-meaning');
    expect(resolveAdaptivePromptType(sampleWy, { reps: 3, lapses: 0 })).toBe('wenyan-context');
  });

  it('builds 4 plausible recall-word options and sense-aligned Wenyan context questions', () => {
    const pool = [
      { word: 'absorb', meaning: '吸收', pos: 'v.' },
      { word: 'accept', meaning: '接受', pos: 'v.' },
      { word: 'adapt', meaning: '适应', pos: 'v.' },
      { word: 'avoid', meaning: '避免', pos: 'v.' }
    ];
    const q = buildRecallWordOptions(sampleEn, pool, 0, () => 0.1);
    expect(q.options).toHaveLength(4);
    expect(q.options).toContain('abandon');
    expect(q.targetMeaning).toBe('放弃，中止');

    const wyQ = buildWenyanContextQuestion(sampleWy, 1, ['离开', '拜见'], () => 0.2);
    expect(wyQ.sentence).toBe('安得广厦千万间。');
    expect(wyQ.correctAnswer).toBe('怎么，哪里');
    expect(wyQ.options).toContain('安逸，安乐');
  });

  it('reinserts failed cards after a gap of 4 cards instead of immediately or at very end', () => {
    const items = Array.from({ length: 8 }, (_, idx) => ({
      word: { ...sampleEn, id: `w_${idx}` },
      progress: null as WordProgress | null,
      kind: 'new' as const
    }));
    const updatedProg: WordProgress = {
      wordId: 'w_0',
      bookId: 'gaokao',
      state: 'learning',
      reps: 0,
      lapses: 1,
      easeFactor: 2.3,
      intervalDays: 0,
      dueAt: '2026-12-22T00:00:00.000Z',
      lastReviewedAt: '2026-12-22T00:00:00.000Z',
      updatedAt: '2026-12-22T00:00:00.000Z',
      dirty: 1
    };

    const res = insertRequeueWithGap(items, 0, updatedProg, {}, 4);
    expect(res.inserted).toBe(true);
    expect(res.nextQueue).toHaveLength(9);
    expect(res.nextQueue[4].word.id).toBe('w_0');
    expect(res.nextQueue[4].progress?.lapses).toBe(1);
    expect(res.nextQueue[4].kind).toBe('review');
  });
});
