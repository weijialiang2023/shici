import { describe, expect, it } from 'vitest';
import {
  englishExampleHasTarget,
  inspectBookData,
  validateEnglishIpa,
  validateWenyanPinyin
} from '../../../scripts/lib/vocab-qc-core.mjs';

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
});
