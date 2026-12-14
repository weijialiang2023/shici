import { describe, expect, it } from 'vitest';
import { buildQaOptions, evaluateQaOutcome, extractSingleMeaning } from '../qaStudy';
import type { VocabWord } from '../../types/vocab';

const makeWord = (overrides: Partial<VocabWord>): VocabWord => ({
  id: 'abandon',
  word: 'abandon',
  subject: 'english',
  ipa: '/əˈbænd(ə)n/',
  pos: 'v.',
  meanings: ['放弃', '遗弃'],
  coreMeanings: ['放弃', '遗弃'],
  extendedMeanings: [],
  unit: 1,
  example: 'He had to abandon the plan.',
  translation: '他不得不放弃这个计划。',
  collocations: [],
  family: '',
  tip: '',
  level: 1,
  category: '',
  ...overrides
});

describe('scientific Q&A study engine', () => {
  it('extractSingleMeaning extracts one concise meaning without multi-sense clutter', () => {
    expect(extractSingleMeaning('v. 放弃；遗弃；放任')).toBe('放弃');
    expect(extractSingleMeaning('（英）人名；保持清醒，持续运转的长期状态，非常复杂')).toBe(
      '保持清醒'
    );
    expect(extractSingleMeaning('同“披”，穿在身上')).toBe('穿在身上');
  });

  it('buildQaOptions produces 4 unique options and excludes secondary valid senses of target word', () => {
    const word = makeWord({
      word: 'address',
      meanings: ['地址', '演说', '解决，处理'],
      coreMeanings: ['地址', '演说']
    });
    const pool = [
      '演说，演讲', // overlaps with target's other meaning -> MUST be excluded!
      '解决问题', // overlaps with target's other meaning -> MUST be excluded!
      '吸收，吸引',
      '废除，取消',
      '调整，校准',
      '陪伴，伴随'
    ];
    const q = buildQaOptions(word, pool, () => 0.35);
    expect(q.options.length).toBe(4);
    expect(new Set(q.options).size).toBe(4);
    expect(q.correctAnswer).toBe('地址');
    expect(q.options[q.correctIndex]).toBe('地址');
    expect(q.options).not.toContain('演说');
    expect(q.options).not.toContain('解决问题');
  });

  it('buildQaOptions handles Wenyan polysemous characters cleanly', () => {
    const wy = makeWord({
      id: 'wy_兵',
      word: '兵',
      subject: 'wenyan',
      ipa: 'bīng',
      pos: '核心实词',
      meanings: ['兵器，武器', '士兵，军队', '战争，军事'],
      coreMeanings: ['兵器，武器', '士兵，军队'],
      extendedMeanings: ['战争，军事']
    });
    const pool = [
      '军队', // overlaps -> excluded
      '边邑，边远地区',
      '生病，困苦',
      '明察，考察',
      '朝廷，早晨'
    ];
    const q = buildQaOptions(wy, pool, () => 0.42);
    expect(q.options.length).toBe(4);
    expect(q.options[q.correctIndex]).toBe('兵器，武器');
    expect(q.options).not.toContain('军队');
  });

  it('evaluateQaOutcome maps accuracy and response latency to SRS ratings scientifically', () => {
    expect(
      evaluateQaOutcome({ isCorrect: false, gaveUp: true, elapsedSec: 1.2, isReview: true }).rating
    ).toBe(1);
    expect(
      evaluateQaOutcome({ isCorrect: false, gaveUp: false, elapsedSec: 2.0, isReview: false }).rating
    ).toBe(1);
    expect(
      evaluateQaOutcome({ isCorrect: true, gaveUp: false, elapsedSec: 8.5, isReview: true }).rating
    ).toBe(2);
    // Unseen new word answered very fast stays capped at 3 (认识) so 1-day confirmation still occurs
    expect(
      evaluateQaOutcome({ isCorrect: true, gaveUp: false, elapsedSec: 1.5, isReview: false }).rating
    ).toBe(3);
    // Fluent recall on a review word earns 4 (很熟)
    expect(
      evaluateQaOutcome({ isCorrect: true, gaveUp: false, elapsedSec: 2.1, isReview: true }).rating
    ).toBe(4);
  });
});
