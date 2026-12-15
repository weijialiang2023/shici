import { describe, expect, it } from 'vitest';
import {
  buildQaOptions,
  evaluateQaOutcome,
  extractDistinctMeanings,
  extractSingleMeaning,
  isRareOrObscureMeaning
} from '../qaStudy';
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

const SAMPLE_POOL = [
  '吸收，吸引',
  '废除，取消',
  '调整，校准',
  '陪伴，伴随',
  '边邑，边远地区',
  '生病，困苦',
  '明察，考察',
  '朝廷，早晨'
];

describe('scientific multi-select Q&A study engine', () => {
  it('extractSingleMeaning extracts one concise meaning without clutter', () => {
    expect(extractSingleMeaning('v. 放弃；遗弃；放任')).toBe('放弃');
    expect(extractSingleMeaning('（英）人名；保持清醒，持续运转的长期状态，非常复杂')).toBe(
      '保持清醒'
    );
    expect(extractSingleMeaning('同“披”，穿在身上')).toBe('穿在身上');
  });

  it('extractDistinctMeanings restricts to coreMeanings and deduplicates overlapping senses', () => {
    const ability = makeWord({
      word: 'ability',
      meanings: ['能力，能耐', '才能', '能力'],
      coreMeanings: ['能力，能耐', '才能']
    });
    expect(extractDistinctMeanings(ability)).toEqual(['能力，能耐', '才能']);

    // Overlapping sense inside coreMeanings is skipped; extendedMeanings are NOT pulled in
    const overlap = makeWord({
      word: 'care',
      meanings: ['关心，照料', '关心', '谨慎，小心'],
      coreMeanings: ['关心，照料', '关心'],
      extendedMeanings: ['谨慎，小心']
    });
    expect(extractDistinctMeanings(overlap)).toEqual(['关心，照料']);
  });

  it('excludes extended/low-frequency senses from correctAnswers and blocks them as distractors', () => {
    const abandon = makeWord({
      word: 'abandon',
      meanings: ['放弃', '遗弃', '放任', '狂热'],
      coreMeanings: ['放弃', '遗弃'],
      extendedMeanings: ['放任', '狂热']
    });
    const poolWithExt = ['放任', '狂热', ...SAMPLE_POOL];
    const q = buildQaOptions(abandon, poolWithExt, () => 0.35);
    expect(q.multiSelect).toBe(true);
    expect(q.options.length).toBe(4);
    expect(q.correctAnswers).toEqual(['放弃', '遗弃']);
    expect(q.options).not.toContain('放任');
    expect(q.options).not.toContain('狂热');
  });

  it('filters rare, slang, proper-noun, and niche-domain senses out of both choices and distractors', () => {
    expect(isRareOrObscureMeaning('<俚>迷幻药', 'english')).toBe(true);
    expect(isRareOrObscureMeaning('〈口〉笔迹', 'english')).toBe(true);
    expect(isRareOrObscureMeaning('(Its)人名', 'english')).toBe(true);
    expect(isRareOrObscureMeaning('（美国海、陆、空三军穿的）蓝色制服', 'english')).toBe(true);
    expect(isRareOrObscureMeaning('(法律)损害，伤害', 'english')).toBe(true);
    expect(isRareOrObscureMeaning('放弃', 'english')).toBe(false);

    const cases: VocabWord[] = [
      makeWord({ word: 'acid', coreMeanings: ['酸', '<俚>迷幻药'], meanings: ['酸', '<俚>迷幻药'] }),
      makeWord({ word: 'fist', coreMeanings: ['拳，拳头', '〈口〉笔迹'], meanings: ['拳，拳头', '〈口〉笔迹'] }),
      makeWord({
        word: 'blue',
        coreMeanings: ['蓝色', '（美国海、陆、空三军穿的）蓝色制服'],
        meanings: ['蓝色', '（美国海、陆、空三军穿的）蓝色制服']
      }),
      makeWord({ word: 'its', coreMeanings: ['它的', '(Its)人名'], meanings: ['它的', '(Its)人名'] }),
      makeWord({
        word: 'prejudice',
        coreMeanings: ['偏见，成见', '(法律)损害，伤害'],
        meanings: ['偏见，成见', '(法律)损害，伤害']
      })
    ];

    const dirtyPool = ['<俚>迷幻药', '(Cubic)人名', '〈口〉笔迹', ...SAMPLE_POOL];
    for (const word of cases) {
      const q = buildQaOptions(word, dirtyPool, () => 0.25);
      expect(q.multiSelect).toBe(false);
      expect(q.options.length).toBe(4);
      expect(q.correctAnswers.length).toBe(1);
      expect(q.options).not.toContain('迷幻药');
      expect(q.options).not.toContain('笔迹');
      expect(q.options).not.toContain('Cubic');
    }
  });

  it('single-meaning words generate 4 options with multiSelect=false', () => {
    const single = makeWord({
      word: 'unique',
      meanings: ['独特的，唯一的'],
      coreMeanings: ['独特的，唯一的']
    });
    const q = buildQaOptions(single, SAMPLE_POOL, () => 0.31);
    expect(q.multiSelect).toBe(false);
    expect(q.options.length).toBe(4);
    expect(q.correctIndices.length).toBe(1);
    expect(q.correctAnswers).toEqual(['独特的，唯一的']);
    expect(q.options[q.correctIndices[0]]).toBe('独特的，唯一的');
  });

  it('2-meaning words generate 4 options (2 correct + 2 distractors) with multiSelect=true', () => {
    const twoSense = makeWord({
      word: 'abnormal',
      meanings: ['反常的，不规则的', '变态的'],
      coreMeanings: ['反常的，不规则的', '变态的']
    });
    const q = buildQaOptions(twoSense, SAMPLE_POOL, () => 0.45);
    expect(q.multiSelect).toBe(true);
    expect(q.options.length).toBe(4);
    expect(new Set(q.options).size).toBe(4);
    expect(q.correctIndices.length).toBe(2);
    expect(q.correctAnswers).toEqual(['反常的，不规则的', '变态的']);
    expect(q.correctIndices.map((i) => q.options[i]).sort()).toEqual(
      ['反常的，不规则的', '变态的'].sort()
    );
  });

  it('3-core-meaning words generate 5 options while Wenyan extended senses are excluded', () => {
    const cheng = makeWord({
      id: 'wy_乘',
      word: '乘',
      subject: 'wenyan',
      ipa: 'chéng',
      pos: '核心实词',
      meanings: ['乘坐，登上', '趁着，凭借', '四马一车'],
      coreMeanings: ['乘坐，登上', '趁着，凭借'],
      extendedMeanings: ['四马一车']
    });
    const qCheng = buildQaOptions(cheng, ['四马一车', ...SAMPLE_POOL], () => 0.42);
    expect(qCheng.multiSelect).toBe(true);
    expect(qCheng.options.length).toBe(4);
    expect(qCheng.correctAnswers).toEqual(['乘坐，登上', '趁着，凭借']);
    expect(qCheng.options).not.toContain('四马一车');

    const polysemous = makeWord({
      id: 'wy_兵',
      word: '兵',
      subject: 'wenyan',
      ipa: 'bīng',
      pos: '核心实词',
      meanings: ['兵器，武器', '士兵，军队', '战争，军事', '用兵策略'],
      coreMeanings: ['兵器，武器', '士兵，军队', '战争，军事'],
      extendedMeanings: ['用兵策略']
    });
    const poolWithOverlap = ['军队', '军备战争', ...SAMPLE_POOL];
    const q = buildQaOptions(polysemous, poolWithOverlap, () => 0.42);
    expect(q.multiSelect).toBe(true);
    expect(q.options.length).toBe(5);
    expect(new Set(q.options).size).toBe(5);
    expect(q.correctIndices.length).toBe(3);
    expect(q.correctAnswers).toEqual(['兵器，武器', '士兵，军队', '战争，军事']);
    expect(q.options).not.toContain('军队');
    expect(q.options).not.toContain('军备战争');
  });

  it('evaluateQaOutcome calibrates SRS ratings for full, partial, wrong, and skipped responses', () => {
    // Full match fast review -> 4 (很熟)
    expect(
      evaluateQaOutcome({
        selectedIndices: [0, 2],
        correctIndices: [0, 2],
        gaveUp: false,
        elapsedSec: 3.6,
        isReview: true,
        multiSelect: true
      })
    ).toMatchObject({ rating: 4, outcomeKind: 'perfect', hitCount: 2, missedCount: 0, wrongCount: 0 });

    // Full match fast unseen new word stays capped at 3 (认识)
    expect(
      evaluateQaOutcome({
        selectedIndices: [1, 3],
        correctIndices: [1, 3],
        gaveUp: false,
        elapsedSec: 2.0,
        isReview: false,
        multiSelect: true
      })
    ).toMatchObject({ rating: 3, outcomeKind: 'perfect' });

    // Full match slow -> 2 (模糊)
    expect(
      evaluateQaOutcome({
        selectedIndices: [0, 1, 2],
        correctIndices: [0, 1, 2],
        gaveUp: false,
        elapsedSec: 12.5,
        isReview: true,
        multiSelect: true
      })
    ).toMatchObject({ rating: 2, outcomeKind: 'perfect' });

    // Partial match (1 of 2 or 2 of 3, zero wrong) -> 2 (模糊 / 提前巩固, NOT re-queued)
    const partial = evaluateQaOutcome({
      selectedIndices: [0, 2],
      correctIndices: [0, 2, 4],
      gaveUp: false,
      elapsedSec: 4.5,
      isReview: false,
      multiSelect: true
    });
    expect(partial).toMatchObject({
      rating: 2,
      outcomeKind: 'partial',
      hitCount: 2,
      missedCount: 1,
      wrongCount: 0,
      verdictLabel: '漏选 1 项 · 提前巩固'
    });

    // Severe partial miss (<50%: 1 of 3 correct) -> 1 (不认识, re-queued)
    expect(
      evaluateQaOutcome({
        selectedIndices: [0],
        correctIndices: [0, 2, 4],
        gaveUp: false,
        elapsedSec: 4.0,
        isReview: false,
        multiSelect: true
      })
    ).toMatchObject({ rating: 1, outcomeKind: 'wrong', hitCount: 1, missedCount: 2 });

    // Any wrong selection -> 1 (不认识, re-queued)
    expect(
      evaluateQaOutcome({
        selectedIndices: [0, 1, 3],
        correctIndices: [0, 1],
        gaveUp: false,
        elapsedSec: 3.2,
        isReview: true,
        multiSelect: true
      })
    ).toMatchObject({ rating: 1, outcomeKind: 'wrong', hitCount: 2, wrongCount: 1 });

    // Give-up -> 1 (不认识, re-queued)
    expect(
      evaluateQaOutcome({
        selectedIndices: [],
        correctIndices: [0, 1],
        gaveUp: true,
        elapsedSec: 2.0,
        isReview: false,
        multiSelect: true
      })
    ).toMatchObject({ rating: 1, outcomeKind: 'wrong', missedCount: 2 });
  });
});
