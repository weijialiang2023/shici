import { describe, expect, it } from 'vitest';
import {
  buildEnglishContextQuestion,
  buildWenyanContextQuestion,
  checkChineseTranslationMatch,
  evaluateKeyEnglishWord,
  gradeForAdaptiveOutcome,
  insertRequeueWithGap,
  promptTypeLabel,
  resolveAdaptivePromptType,
  shouldAutoSpeakStudyCard,
  shouldSuppressAudioForPrompt
} from '../studyProgression';
import { pickTargetSenseIndex } from '../../db/database';
import type { SenseProgressRecord, VocabWord, WordProgress } from '../../types/vocab';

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
  level: 1,
  category: ''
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

describe('English->Chinese multi-format progression & key-word 英译中', () => {
  it('eliminates all 中译英 modes and rotates non-key English words across 3 English->Chinese formats', () => {
    const f0 = resolveAdaptivePromptType(sampleEn, null, { index: 0, isKeyWord: false });
    const f1 = resolveAdaptivePromptType(sampleEn, null, { index: 1, isKeyWord: false });
    const f2 = resolveAdaptivePromptType(sampleEn, null, { index: 2, isKeyWord: false });
    expect([f0, f1, f2]).toEqual(['en-meaning', 'en-context-meaning', 'en-listen-meaning']);

    // Expressions skip listening-only and alternate meaning / context-meaning
    const phrase: VocabWord = { ...sampleEn, word: 'give up', category: 'expression' };
    expect(resolveAdaptivePromptType(phrase, null, { index: 0 })).toBe('en-meaning');
    expect(resolveAdaptivePromptType(phrase, null, { index: 1 })).toBe('en-context-meaning');

    // Wenyan always stays context-based
    expect(resolveAdaptivePromptType(sampleWy, { reps: 3, lapses: 0 }, { index: 2 })).toBe('wenyan-context');

    // Labels are crisp and contain no spelling/recall-word copy
    expect(promptTypeLabel('en-translate')).toBe('重点英译中');
    expect(promptTypeLabel('en-context-meaning')).toBe('语境判义');
    expect(promptTypeLabel('en-listen-meaning')).toBe('听音辨义');
    expect(promptTypeLabel('en-meaning')).toBe('看词选义');
  });

  it('routes key English words to en-translate (重点英译中) by clear priority reason', () => {
    const sec = new Set(['address', 'cover']);
    const prio = new Set(['abandon', 'develop']);

    expect(
      evaluateKeyEnglishWord(sampleEn, {
        isMistake: true,
        isFavorite: true,
        secondaryKeySet: sec,
        priorityWordSet: prio
      })
    ).toEqual({ isKey: true, reason: '错词' });

    expect(
      evaluateKeyEnglishWord(sampleEn, {
        isFavorite: true,
        priorityWordSet: prio
      })
    ).toEqual({ isKey: true, reason: '收藏' });

    expect(
      evaluateKeyEnglishWord(
        { ...sampleEn, word: 'address' },
        { secondaryKeySet: sec, priorityWordSet: prio }
      )
    ).toEqual({ isKey: true, reason: '熟词生义' });

    expect(
      evaluateKeyEnglishWord(sampleEn, { priorityWordSet: prio })
    ).toEqual({ isKey: true, reason: '高频重点' });

    expect(
      evaluateKeyEnglishWord({ ...sampleEn, word: 'apple', level: 1, category: '' }, { priorityWordSet: prio })
    ).toEqual({ isKey: false });

    // Key word overrides normal rotation with en-translate
    expect(resolveAdaptivePromptType(sampleEn, null, { index: 1, isKeyWord: true })).toBe('en-translate');
    expect(gradeForAdaptiveOutcome(true, 'en-translate', 4)).toBe(4);
    expect(gradeForAdaptiveOutcome(true, 'en-translate', 10)).toBe(3);
    expect(gradeForAdaptiveOutcome(false, 'en-translate', 3)).toBe(1);
  });

  it('matches typed Chinese translations accurately (including secondary meanings)', () => {
    expect(checkChineseTranslationMatch('放弃', sampleEn).matched).toBe(true);
    expect(checkChineseTranslationMatch('遗弃', sampleEn).matched).toBe(true);
    expect(checkChineseTranslationMatch('v. 中止', sampleEn).matched).toBe(true);
    expect(checkChineseTranslationMatch('快乐，开心', sampleEn).matched).toBe(false);
    expect(checkChineseTranslationMatch('   ', sampleEn).matched).toBe(false);

    // Accepts Gaokao secondary meaning for key words
    const addressWord: VocabWord = {
      ...sampleEn,
      word: 'address',
      meanings: ['n. 地址'],
      coreMeanings: ['n. 地址']
    };
    const secEntry = { commonMeaning: '地址；演说', secondaryMeaning: '解决，处理（问题）' };
    expect(checkChineseTranslationMatch('解决', addressWord, secEntry).matched).toBe(true);
    expect(checkChineseTranslationMatch('处理问题', addressWord, secEntry).matched).toBe(true);
    expect(checkChineseTranslationMatch('跑步', addressWord, secEntry).matched).toBe(false);
  });

  it('builds 4 distinct Chinese options for English context and Wenyan context questions', () => {
    const pool = [
      { word: 'absorb', meaning: '吸收，吸引', pos: 'v.' },
      { word: 'accept', meaning: '接受，认可', pos: 'v.' },
      { word: 'adapt', meaning: '适应，调整', pos: 'v.' },
      { word: 'avoid', meaning: '避免，躲开', pos: 'v.' }
    ];
    const enQ = buildEnglishContextQuestion(sampleEn, 0, pool, () => 0.15);
    expect(enQ.options).toHaveLength(4);
    expect(new Set(enQ.options).size).toBe(4);
    expect(enQ.options[enQ.correctIndex]).toBe(enQ.correctAnswer);
    expect(enQ.sentence).toBe(sampleEn.example);

    const wyQ = buildWenyanContextQuestion(sampleWy, 1, ['离开', '拜见'], () => 0.2);
    expect(wyQ).not.toBeNull();
    expect(wyQ!.sentence).toBe('安得广厦千万间。');
    expect(wyQ!.correctAnswer).toBe('怎么，哪里');
    expect(wyQ!.options).toContain('安逸，安乐');

    const unreviewedWy: VocabWord = {
      ...sampleWy,
      id: 'wy_潜',
      word: '潜',
      reviewStatus: 'unreviewed',
      senseExamples: [{ meaning: '潜伏', example: '', reviewStatus: 'unreviewed' }]
    };
    expect(buildWenyanContextQuestion(unreviewedWy, 0, ['离开', '拜见'])).toBeNull();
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

  it('masters Gaokao core meanings first before rotating to extended polysemy senses', () => {
    expect(pickTargetSenseIndex(sampleWy, [])).toBe(0);

    const afterCore0: SenseProgressRecord[] = [
      { key: 'wy_安#0', wordId: 'wy_安', senseIndex: 0, meaning: '安逸，安乐', reps: 1, lapses: 0, lastResult: 'ok', updatedAt: '' }
    ];
    expect(pickTargetSenseIndex(sampleWy, afterCore0)).toBe(1);

    const afterCore01: SenseProgressRecord[] = [
      ...afterCore0,
      { key: 'wy_安#1', wordId: 'wy_安', senseIndex: 1, meaning: '怎么，哪里', reps: 1, lapses: 0, lastResult: 'ok', updatedAt: '' }
    ];
    expect(pickTargetSenseIndex(sampleWy, afterCore01)).toBe(2);

    const core0Relapsed: SenseProgressRecord[] = [
      { key: 'wy_安#0', wordId: 'wy_安', senseIndex: 0, meaning: '安逸，安乐', reps: 0, lapses: 1, lastResult: 'wrong', updatedAt: '' },
      { key: 'wy_安#1', wordId: 'wy_安', senseIndex: 1, meaning: '怎么，哪里', reps: 2, lapses: 0, lastResult: 'ok', updatedAt: '' }
    ];
    expect(pickTargetSenseIndex(sampleWy, core0Relapsed)).toBe(0);
  });

  it('never suppresses audio since all English prompts are English->Chinese, and always speaks listen-meaning', () => {
    expect(shouldSuppressAudioForPrompt('en-meaning')).toBe(false);
    expect(shouldSuppressAudioForPrompt('en-context-meaning')).toBe(false);
    expect(shouldSuppressAudioForPrompt('en-listen-meaning')).toBe(false);
    expect(shouldSuppressAudioForPrompt('en-translate')).toBe(false);

    expect(
      shouldAutoSpeakStudyCard({
        autoSpeak: false,
        subject: 'english',
        studyMode: 'qa',
        promptType: 'en-listen-meaning'
      })
    ).toBe(true);
    expect(
      shouldAutoSpeakStudyCard({
        autoSpeak: true,
        subject: 'english',
        studyMode: 'qa',
        promptType: 'en-translate'
      })
    ).toBe(true);
    expect(
      shouldAutoSpeakStudyCard({
        autoSpeak: true,
        subject: 'wenyan',
        studyMode: 'flashcard',
        promptType: 'wenyan-context'
      })
    ).toBe(false);
  });
});
