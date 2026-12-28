import { describe, expect, it } from 'vitest';
import {
  applyReviewCsvToWords,
  parseCsvRows,
  serializeWenyanReviewCsv
} from '../../../scripts/lib/wenyan-csv.mjs';
import { inspectWenyanEntry } from '../../../scripts/lib/wenyan-validator.mjs';

const SAMPLE_WORDS = [
  {
    id: 'wy_假',
    word: '假',
    ipa: 'jiǎ',
    meanings: ['借，借用', '假如，如果'],
    modernMeanings: ['假期（现代常用）'],
    senseExamples: [
      {
        meaning: '借，借用',
        example: '假舟楫者，非能水也，而绝江河。',
        translation: '借助船只的人，并非擅长游泳，却能横渡江河。',
        sourceTitle: '《劝学》',
        author: '荀子',
        originSource: '统编高中语文教材',
        reviewStatus: 'machine_reviewed'
      },
      {
        meaning: '假如，如果',
        example: '',
        translation: '',
        sourceTitle: '',
        author: '',
        originSource: '待核对-缺定本例句',
        reviewStatus: 'unreviewed'
      }
    ]
  }
];

describe('Wenyan teacher review CSV export/import workflow', () => {
  it('round-trips UTF-8 BOM CSV with quotes, commas, and unreviewed-first sorting', () => {
    const csv = serializeWenyanReviewCsv(SAMPLE_WORDS, { sortUnreviewedFirst: true });
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const parsed = parseCsvRows(csv);
    expect(parsed).toHaveLength(2);
    // Unreviewed sense sorted first for teacher attention
    expect(parsed[0].senseIndex).toBe('1');
    expect(parsed[0].reviewStatus).toBe('unreviewed');
    expect(parsed[1].senseIndex).toBe('0');
    expect(parsed[1].example).toBe('假舟楫者，非能水也，而绝江河。');
    expect(parsed[1].modernMeanings).toBe('假期（现代常用）');
  });

  it('promotes teacher-approved rows to human_verified and rejects bad decisions or duplicate examples', () => {
    const csv = serializeWenyanReviewCsv(SAMPLE_WORDS);
    const rows = parseCsvRows(csv);
    rows[0].example = '假令仆伏法受诛，若九牛亡一毛。';
    rows[0].translation = '假使我依法受到处死，就像九头牛身上掉了一根毛。';
    rows[0].sourceTitle = '《报任安书》';
    rows[0].author = '司马迁';
    rows[0].originSource = '统编高中语文教材';
    rows[0].teacherDecision = '修改后通过';
    rows[1].teacherDecision = '通过';

    const okRes = applyReviewCsvToWords(SAMPLE_WORDS, rows);
    expect(okRes.errors).toHaveLength(0);
    expect(okRes.humanVerifiedCount).toBe(2);
    expect(okRes.words[0].reviewStatus).toBe('human_verified');
    expect(inspectWenyanEntry('curated', 'data/books/curated.json', okRes.words[0]).errors).toHaveLength(0);

    // Invalid decision rejected
    const badDecisionRows = parseCsvRows(csv);
    badDecisionRows[0].teacherDecision = '随便';
    expect(applyReviewCsvToWords(SAMPLE_WORDS, badDecisionRows).errors.length).toBeGreaterThan(0);

    // Duplicate example across senses caught by validator before write
    const dupRows = parseCsvRows(csv);
    dupRows[0].example = '假舟楫者，非能水也，而绝江河。';
    dupRows[0].translation = '重复例句';
    dupRows[0].sourceTitle = '《劝学》';
    dupRows[0].author = '荀子';
    dupRows[0].teacherDecision = '通过';
    const dupApplied = applyReviewCsvToWords(SAMPLE_WORDS, dupRows);
    const dupValidation = inspectWenyanEntry('curated', 'data/books/curated.json', dupApplied.words[0]);
    expect(dupValidation.errors.some((e) => e.rule === 'wenyan_duplicate_sense_example')).toBe(true);
  });
});
