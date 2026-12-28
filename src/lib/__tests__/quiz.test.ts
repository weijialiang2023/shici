import { describe, expect, it } from 'vitest';
import { buildWenyanQuizOptions, computeSpellingDiff, maskWordInExample } from '../quiz';
import type { VocabWord } from '../../types/vocab';

const SAMPLE_WENYAN: VocabWord = {
  id: 'wy_兵',
  word: '兵',
  subject: 'wenyan',
  ipa: 'bīng',
  pos: '实词',
  meanings: ['兵器，武器', '士兵，军队', '战争，军事'],
  coreMeanings: ['兵器，武器'],
  extendedMeanings: ['士兵，军队', '战争，军事'],
  unit: 1,
  example: '收天下之兵，聚之咸阳。',
  translation: '收缴天下的兵器，集中到咸阳。',
  collocations: ['《过秦论》'],
  family: '',
  tip: '',
  level: 1,
  category: 'core'
};

describe('Active recall quiz helpers', () => {
  it('masks English words including irregulars and consonant-doubled inflections without leaking', () => {
    const res1 = maskWordInExample('She addressed the audience warmly yesterday.', 'address');
    expect(res1.found).toBe(true);
    expect(res1.masked).toBe('She ______ the audience warmly yesterday.');

    const resIrreg = maskWordInExample('He took the early bus and has taken it all week.', 'take');
    expect(resIrreg.found).toBe(true);
    expect(resIrreg.masked).toBe('He ______ the early bus and has ______ it all week.');

    const resDouble = maskWordInExample('They planned a trip after the rain stopped.', 'plan');
    expect(resDouble.found).toBe(true);
    expect(resDouble.masked).toBe('They ______ a trip after the rain stopped.');

    const resChild = maskWordInExample('The children played in the yard.', 'child');
    expect(resChild.found).toBe(true);
    expect(resChild.masked).toBe('The ______ played in the yard.');

    const res2 = maskWordInExample('No matching word appears here.', 'abandon');
    expect(res2.found).toBe(false);
  });

  it('computes char-level spelling diff accurately', () => {
    const diff = computeSpellingDiff('abndon', 'abandon');
    expect(diff[0].status).toBe('match');
    expect(diff[2].status).toBe('wrong');
    expect(diff[diff.length - 1].status).toBe('missing');
  });

  it('builds 4 unique Wenyan MCQ options using polysemy first and pool fallback', () => {
    const q1 = buildWenyanQuizOptions(SAMPLE_WENYAN, ['离开', '拜见', '跑，奔跑'], () => 0.42);
    expect(q1.options).toHaveLength(4);
    expect(new Set(q1.options).size).toBe(4);
    expect(q1.options[q1.correctIndex]).toBe('兵器，武器');
    expect(q1.options).toContain('士兵，军队');
    expect(q1.options).toContain('战争，军事');

    // Single-sense word falls back to distractor pool without duplicates
    const singleSense: VocabWord = {
      ...SAMPLE_WENYAN,
      id: 'wy_单一',
      word: '造',
      meanings: ['到，前往', '到，前往'],
      coreMeanings: ['到，前往']
    };
    const q2 = buildWenyanQuizOptions(singleSense, ['到，前往', '离开', '跑，奔跑', '拜见', '离开'], () => 0.3);
    expect(q2.options).toHaveLength(4);
    expect(new Set(q2.options).size).toBe(4);
    expect(q2.options[q2.correctIndex]).toBe('到，前往');
  });

  it('excludes unreviewed senses and modernMeanings from Wenyan quiz options', () => {
    const mixed: VocabWord = {
      ...SAMPLE_WENYAN,
      id: 'wy_劳',
      word: '劳',
      meanings: ['费力，辛苦', '慰劳，安抚', '未审义项'],
      modernMeanings: ['人类创造物质或精神财富的活动劳力', '烦劳劳驾'],
      senseExamples: [
        {
          meaning: '费力，辛苦',
          example: '劳其筋骨。',
          translation: '使他的筋骨劳累。',
          source: '《孟子》',
          reviewStatus: 'machine_reviewed'
        },
        {
          meaning: '慰劳，安抚',
          example: '既劳军。',
          translation: '慰劳军队。',
          source: '《史记》',
          reviewStatus: 'machine_reviewed'
        },
        {
          meaning: '未审义项',
          example: '',
          reviewStatus: 'unreviewed'
        }
      ]
    };

    const q = buildWenyanQuizOptions(mixed, ['离开', '拜见', '跑，奔跑', '烦劳劳驾'], () => 0.25);
    expect(q.options).toContain('费力，辛苦');
    expect(q.options).not.toContain('未审义项');
    expect(q.options).not.toContain('人类创造物质或精神财富的活动劳力');
    expect(q.options).not.toContain('烦劳劳驾');
  });
});
