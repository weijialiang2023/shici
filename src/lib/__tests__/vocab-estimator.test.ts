import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeWordRetention, estimateVocabulary } from '../vocabEstimator';
import type { CalibrationSample, VocabBandsData, WordProgress } from '../../types/vocab';

function loadBandsFixture(): VocabBandsData {
  const root = path.resolve(__dirname, '../../..');
  return JSON.parse(fs.readFileSync(path.join(root, 'public/data/vocab-bands.json'), 'utf8')) as VocabBandsData;
}

function makeProgress(
  wordId: string,
  bookId: string,
  known: boolean,
  now: Date
): WordProgress {
  const isoNow = now.toISOString();
  return {
    wordId,
    bookId,
    state: known ? 'mastered' : 'learning',
    reps: known ? 4 : 0,
    lapses: known ? 0 : 2,
    easeFactor: known ? 2.6 : 1.7,
    intervalDays: known ? 24 : 0,
    dueAt: new Date(now.getTime() + (known ? 20 : 0) * 86400000).toISOString(),
    lastReviewedAt: isoNow,
    updatedAt: isoNow,
    dirty: 0
  };
}

describe('Psychometric Vocabulary Size Estimator', () => {
  const bandsData = loadBandsFixture();
  const now = new Date('2026-12-13T12:00:00.000Z');

  it('has complete band coverage and calibration pools for English and Wenyan', () => {
    expect(Object.keys(bandsData.english.wordBand)).toHaveLength(6907);
    expect(Object.keys(bandsData.wenyan.wordBand)).toHaveLength(1200);
    expect(bandsData.english.calibrationPools['1']).toHaveLength(30);
    expect(bandsData.english.calibrationPools['4']).toHaveLength(30);
    expect(bandsData.wenyan.calibrationPools['1']).toHaveLength(20);
    expect(bandsData.wenyan.calibrationPools['3']).toHaveLength(20);
  });

  it('orders word retention continuously from fresh mastered > stale overdue > lapsed learning', () => {
    const freshMastered = makeProgress('abandon', 'gaokao', true, now);
    const staleReview: WordProgress = {
      ...freshMastered,
      state: 'review',
      reps: 2,
      intervalDays: 5,
      lastReviewedAt: new Date(now.getTime() - 20 * 86400000).toISOString()
    };
    const lapsedLearning = makeProgress('ability', 'gaokao', false, now);

    const rFresh = computeWordRetention(freshMastered, now);
    const rStale = computeWordRetention(staleReview, now);
    const rLapsed = computeWordRetention(lapsedLearning, now);

    expect(rFresh).toBeGreaterThan(0.9);
    expect(rStale).toBeLessThan(rFresh);
    expect(rLapsed).toBeLessThan(0.2);
  });

  it('monotonically tightens error margin and raises confidence as more words are learned (English & Wenyan)', () => {
    const enIds = Object.keys(bandsData.english.wordBand);
    const enSizes = [10, 60, 300, 1200];
    const enMargins: number[] = [];
    const enConfs: number[] = [];

    for (const count of enSizes) {
      const progressList = enIds.slice(0, count).map((id, idx) =>
        makeProgress(id, 'gaokao', idx % 10 < 7, now)
      );
      const est = estimateVocabulary({
        subject: 'english',
        progressList,
        calibrationSamples: [],
        bandsData,
        now
      });
      enMargins.push(est.marginOfError);
      enConfs.push(est.confidencePct);
    }

    for (let i = 1; i < enSizes.length; i += 1) {
      expect(enMargins[i]).toBeLessThan(enMargins[i - 1]);
      expect(enConfs[i]).toBeGreaterThan(enConfs[i - 1]);
    }

    const wyIds = Object.keys(bandsData.wenyan.wordBand);
    const wySizes = [10, 50, 200, 600];
    const wyMargins: number[] = [];
    const wyConfs: number[] = [];

    for (const count of wySizes) {
      const progressList = wyIds.slice(0, count).map((id, idx) =>
        makeProgress(id, 'wenyan', idx % 10 < 7, now)
      );
      const est = estimateVocabulary({
        subject: 'wenyan',
        progressList,
        calibrationSamples: [],
        bandsData,
        now
      });
      wyMargins.push(est.marginOfError);
      wyConfs.push(est.confidencePct);
    }

    for (let i = 1; i < wySizes.length; i += 1) {
      expect(wyMargins[i]).toBeLessThan(wyMargins[i - 1]);
      expect(wyConfs[i]).toBeGreaterThan(wyConfs[i - 1]);
    }
  });

  it('distinguishes high vs low mastery and lets real SRS override calibration samples', () => {
    const enIds = Object.keys(bandsData.english.wordBand).slice(0, 120);
    const highEst = estimateVocabulary({
      subject: 'english',
      progressList: enIds.map((id) => makeProgress(id, 'gaokao', true, now)),
      calibrationSamples: [],
      bandsData,
      now
    });
    const lowEst = estimateVocabulary({
      subject: 'english',
      progressList: enIds.map((id) => makeProgress(id, 'gaokao', false, now)),
      calibrationSamples: [],
      bandsData,
      now
    });
    expect(highEst.estimatedTotal).toBeGreaterThan(lowEst.estimatedTotal + 2000);

    // Real SRS failure overrides earlier calibration sample "known: true" for the same wordId
    const calib: CalibrationSample[] = [
      { wordId: 'abandon', subject: 'english', band: 1, known: true, testedAt: now.getTime() - 10000 }
    ];
    const merged = estimateVocabulary({
      subject: 'english',
      progressList: [makeProgress('abandon', 'gaokao', false, now)],
      calibrationSamples: calib,
      bandsData,
      now
    });
    expect(merged.sampleCount).toBe(1);
    expect(merged.measuredKnown).toBe(0);
  });
});
