import { describe, expect, it } from 'vitest';
import {
  englishExampleHasTarget,
  inspectBookData,
  validateEnglishIpa,
  validateWenyanPinyin
} from '../../../scripts/lib/vocab-qc-core.mjs';
import {
  inspectWenyanCrossBookConsistency,
  inspectWenyanEntry
} from '../../../scripts/lib/wenyan-validator.mjs';

describe('vocab QC engine (scripts/lib/vocab-qc-core.mjs)', () => {
  it('matches English regular, irregular, compound, spelling-variant, and phrasal inflections', () => {
    expect(englishExampleHasTarget('beat', 'Brazil were beaten 2-1.')).toBe(true);
    expect(englishExampleHasTarget('grandchild', 'Mary loves her grandchildren.')).toBe(true);
    expect(englishExampleHasTarget('undo', 'The screws can be undone by hand.')).toBe(true);
    expect(englishExampleHasTarget('study', 'She studied hard and studies every day.')).toBe(true);
    expect(englishExampleHasTarget('stop', 'They stopped talking when the bell rang.')).toBe(true);
    expect(englishExampleHasTarget('colour', 'What color do you prefer?')).toBe(true);
    expect(englishExampleHasTarget('ok', 'It was okay, not brilliant.')).toBe(true);
    expect(englishExampleHasTarget('give up', 'Never give up on your dream.')).toBe(true);

    // Must fail when target is genuinely missing or glued without spaces
    expect(englishExampleHasTarget('difference', 'between us.')).toBe(false);
    expect(englishExampleHasTarget('logic', 'There isa certain logicin their choice.')).toBe(false);
    expect(englishExampleHasTarget('intelligent', 'a group of highly intelligentstudents')).toBe(false);
  });

  it('validates English IPA and Wenyan Pinyin accurately', () => {
    expect(validateEnglishIpa('/əˈbænd(ə)n/')).toBeNull();
    expect(validateEnglishIpa('/ˈbɝdkedʒ/')).toBeNull();
    expect(validateEnglishIpa('/ˌɪndɪsˈpɛnsəb!/')).toMatch(/非法字符|OCR/);
    expect(validateEnglishIpa('/ˈtʃεəˌwumən/')).toMatch(/希腊字母/);
    expect(validateEnglishIpa('/laɪv；lɪv/')).toMatch(/中文全角标点/);
    expect(validateEnglishIpa('abandon')).toMatch(/未用/);

    expect(validateWenyanPinyin('ān')).toBeNull();
    expect(validateWenyanPinyin('bèi / pī')).toBeNull();
    expect(validateWenyanPinyin('le')).toBeNull();
    expect(validateWenyanPinyin('zhe')).toBeNull();
    expect(validateWenyanPinyin('an1')).toMatch(/数字/);
    expect(validateWenyanPinyin('bing')).toMatch(/缺少声调/);
    expect(validateWenyanPinyin('/ān/')).toMatch(/IPA/);
  });

  it('separates definite errors from manual-review warnings with file, id, and reason', () => {
    const enRes = inspectBookData('gaokao', 'data/books/gaokao.json', {
      words: [
        {
          id: 'ok1',
          word: 'abandon',
          ipa: '/əˈbændən/',
          unit: 1,
          meanings: ['放弃'],
          example: 'They had to abandon the plan in heavy rain.',
          translation: '他们不得不在大雨中放弃计划。'
        },
        {
          id: 'ok1', // duplicate id
          word: 'Abandon', // duplicate word
          ipa: '/bad!/', // bad IPA
          unit: 1,
          meanings: [], // empty meanings
          example: 'between us.', // missing target
          translation: '' // empty translation
        }
      ]
    });

    const rules = new Set(enRes.errors.map((e: { rule: string }) => e.rule));
    expect(rules.has('duplicate_entry')).toBe(true);
    expect(rules.has('malformed_phonetics')).toBe(true);
    expect(rules.has('missing_required_field')).toBe(true);
    expect(rules.has('missing_target_in_example')).toBe(true);
    expect(rules.has('empty_translation')).toBe(true);
    for (const err of enRes.errors) {
      expect(err.file).toBe('data/books/gaokao.json');
      expect(err.id).toBeTruthy();
      expect(err.reason).toBeTruthy();
    }

    // Wenyan extension missing translation or variant glyph goes to warnings, NOT errors
    const wyRes = inspectBookData('wenyan', 'data/books/wenyan.json', {
      words: [
        {
          id: 'wy_龙',
          word: '龙',
          ipa: 'lóng',
          unit: 13,
          category: 'extension',
          meanings: ['古代传说中的神异动物'],
          example: '龍，鳞虫之长。',
          translation: ''
        },
        {
          id: 'wy_帅',
          word: '帅',
          ipa: 'shuài',
          unit: 17,
          category: 'extension',
          meanings: ['统帅'],
          example: '同本义 [shawl],佩巾也。',
          translation: ''
        }
      ]
    });

    // wy_龙 has zero definite errors (variant glyph + empty extension translation -> warnings only)
    expect(wyRes.errors.filter((e: { id: string }) => e.id === 'wy_龙')).toHaveLength(0);
    expect(wyRes.warnings.filter((w: { id: string }) => w.id === 'wy_龙').length).toBeGreaterThanOrEqual(2);
    // wy_帅 has leaked English gloss [shawl] -> definite error
    expect(wyRes.errors.some((e: { id: string; rule: string }) => e.id === 'wy_帅' && e.rule === 'corrupted_content')).toBe(true);
  });

  it('catches Wenyan Stage 1 errors: duplicate sense examples, garbled （如：, Shuowen citations, missing fields, and cross-book drift', () => {
    const badJia = inspectWenyanEntry('curated', 'data/books/curated.json', {
      id: 'wy_假',
      word: '假',
      meanings: ['借，借用', '假如，如果', '虚假，不真实'],
      senseExamples: [
        {
          meaning: '借，借用',
          example: '假舟楫者，非能水也，而绝江河。',
          translation: '借助船只的人。',
          sourceTitle: '《劝学》',
          author: '荀子',
          originSource: '统编高中语文教材',
          reviewStatus: 'machine_reviewed'
        },
        {
          meaning: '假如，如果',
          example: '乃悟前狼假寐，盖以诱敌。',
          translation: '',
          sourceTitle: '',
          originSource: '统编初中语文教材',
          reviewStatus: 'machine_reviewed'
        },
        {
          meaning: '虚假，不真实',
          example: '乃悟前狼假寐，盖以诱敌。',
          translation: '假装睡觉。',
          sourceTitle: '《狼》',
          originSource: '统编初中语文教材',
          reviewStatus: 'machine_reviewed'
        }
      ]
    });
    const jiaRules = new Set(badJia.errors.map((e) => e.rule));
    expect(jiaRules.has('wenyan_duplicate_sense_example')).toBe(true);
    expect(jiaRules.has('wenyan_incomplete_sense')).toBe(true);

    const badText = inspectWenyanEntry('wenyan', 'data/books/wenyan.json', {
      id: 'wy_潜',
      word: '潜',
      meanings: ['隐蔽，隐（如：藏的潜伏）'],
      senseExamples: [
        {
          meaning: '潜伏',
          example: '潜,涉水也。',
          translation: '潜就是涉水。',
          sourceTitle: '《说文》',
          originSource: '公版古籍定本',
          reviewStatus: 'machine_reviewed'
        }
      ]
    });
    const textRules = new Set(badText.errors.map((e) => e.rule));
    expect(textRules.has('wenyan_garbled_text')).toBe(true);
    expect(textRules.has('wenyan_shuowen_example')).toBe(true);

    const mismatch = inspectWenyanCrossBookConsistency(
      { words: [{ id: 'wy_假', word: '假', senseExamples: [{ meaning: 'a', example: '假x' }] }] },
      { words: [{ id: 'wy_假', word: '假', senseExamples: [{ meaning: 'b', example: '假y' }] }] },
      { words: [{ id: 'wy_假', word: '假', unit: 3, senseExamples: [{ meaning: 'a', example: '假x' }] }] }
    );
    expect(mismatch.some((e) => e.rule === 'wenyan_cross_book_mismatch')).toBe(true);

    // Modern Chinese cue inside a reviewed sense fails hard; inside unseparated unreviewed sense warns
    const modernReviewed = inspectWenyanEntry('wenyan', 'data/books/wenyan.json', {
      id: 'wy_高',
      word: '高',
      meanings: ['敬词有何高见？请问高寿？'],
      senseExamples: [
        {
          meaning: '敬词有何高见？请问高寿？',
          example: '请问高寿？',
          translation: '请问年纪多大了？',
          sourceTitle: '《现代》',
          originSource: '自检',
          reviewStatus: 'machine_reviewed'
        }
      ]
    });
    expect(modernReviewed.errors.some((e) => e.rule === 'wenyan_modern_sense_mixed')).toBe(true);
  });

  it('catches English Stage 2 defects: embedded POS, raw 【】 brackets, duplicate meanings, unmatched parens', () => {
    const res = inspectBookData('cet4', 'data/books/cet4.json', {
      words: [
        {
          id: 'chem_test',
          word: 'chemical',
          ipa: '/ˈkemɪkl/',
          unit: 1,
          meanings: ['化学的 n. 化学制品', '化学的 n. 化学制品', '未闭合（测试'],
          example: 'The chemical reaction was fast.',
          translation: '这个化学反应很快。【化】',
          collocations: ['surplus labour 【政治经济学】剩余劳动']
        }
      ]
    });
    const rules = res.errors.map((e: { rule: string }) => e.rule);
    expect(rules.filter((r: string) => r === 'corrupted_content').length).toBeGreaterThanOrEqual(3);
    expect(rules).toContain('duplicate_entry');
  });
});
