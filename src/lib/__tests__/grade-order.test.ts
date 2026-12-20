import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateWordForGrade,
  interleaveByGrade,
  selectGradeOrderedTuples
} from '../gradeOrder';
import type { SearchTuple } from '../../types/vocab';

describe('grade/semester-aware vocabulary ordering (1:1 mix)', () => {
  it('identifies PEP Grade 10 Fall (g1a) English & Wenyan curriculum anchors accurately', () => {
    expect(
      evaluateWordForGrade({ wordText: 'freshman', subject: 'english', gradeLevel: 'g1a' }).isTarget
    ).toBe(true);
    expect(
      evaluateWordForGrade({ wordText: 'heritage', subject: 'english', gradeLevel: 'g1a' }).isTarget
    ).toBe(true);
    // g2b anchor word should NOT be treated as g1a target
    expect(
      evaluateWordForGrade({ wordText: 'sculpture', subject: 'english', gradeLevel: 'g1a' }).isTarget
    ).toBe(false);

    // Wenyan g1a (《劝学》《师说》《赤壁赋》)
    expect(
      evaluateWordForGrade({ wordText: '绝', subject: 'wenyan', gradeLevel: 'g1a' }).isTarget
    ).toBe(true);
    expect(
      evaluateWordForGrade({ wordText: '师', subject: 'wenyan', gradeLevel: 'g1a' }).isTarget
    ).toBe(true);
  });

  it('interleaveByGrade mixes target-grade and other words at ~1:1 ratio in alternating order', () => {
    const candidates = [
      ...Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, isTarget: true, score: 100 - i })),
      ...Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, isTarget: false, score: 50 - i }))
    ];

    const picked10 = interleaveByGrade(
      candidates,
      (c) => ({ isTarget: c.isTarget, score: c.score }),
      10
    );
    expect(picked10.length).toBe(10);
    const targetCount10 = picked10.filter((p) => p.gradeMatch).length;
    const otherCount10 = picked10.filter((p) => !p.gradeMatch).length;
    expect(targetCount10).toBe(5);
    expect(otherCount10).toBe(5);
    // Alternates target -> other -> target -> other, starting with target first
    expect(picked10.map((p) => p.gradeMatch)).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false
    ]);

    // 15-word daily batch -> 8 target + 7 other
    const picked15 = interleaveByGrade(
      candidates,
      (c) => ({ isTarget: c.isTarget, score: c.score }),
      15
    );
    expect(picked15.filter((p) => p.gradeMatch).length).toBe(8);
    expect(picked15.filter((p) => !p.gradeMatch).length).toBe(7);
  });

  it('backfills cleanly when target-grade pool is nearly exhausted', () => {
    const candidates = [
      { id: 't0', isTarget: true, score: 100 },
      { id: 't1', isTarget: true, score: 95 },
      ...Array.from({ length: 10 }, (_, i) => ({ id: `o${i}`, isTarget: false, score: 40 - i }))
    ];
    const picked = interleaveByGrade(
      candidates,
      (c) => ({ isTarget: c.isTarget, score: c.score }),
      8
    );
    expect(picked.length).toBe(8);
    expect(picked.filter((p) => p.gradeMatch).length).toBe(2);
    expect(picked.filter((p) => !p.gradeMatch).length).toBe(6);
  });

  it('produces distinct ~1:1 queues for g1a vs g2a on real gaokao search index', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/search/gaokao.json');
    const tuples = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as SearchTuple[];

    const qG1a = selectGradeOrderedTuples({
      unseenTuples: tuples,
      subject: 'english',
      gradeLevel: 'g1a',
      targetCount: 15
    });
    const qG2a = selectGradeOrderedTuples({
      unseenTuples: tuples,
      subject: 'english',
      gradeLevel: 'g2a',
      targetCount: 15
    });

    expect(qG1a.length).toBe(15);
    expect(qG1a.filter((x) => x.gradeMatch).length).toBe(8);
    expect(qG1a.filter((x) => !x.gradeMatch).length).toBe(7);
    expect(qG1a[0].gradeMatch).toBe(true);
    expect(qG1a[1].gradeMatch).toBe(false);

    const wordsG1a = qG1a.map((x) => x.tuple[1]);
    const wordsG2a = qG2a.map((x) => x.tuple[1]);
    expect(wordsG1a).not.toEqual(wordsG2a);
  });
});
