import type { GradeLevel } from '../types/vocab';

export interface GradeOption {
  id: GradeLevel;
  label: string;
  shortLabel: string;
  group: 'all' | 'junior' | 'senior';
  /** 1..6 within junior or senior stage, 0 for 'all' */
  semesterRank: number;
}

export const GRADE_OPTIONS: GradeOption[] = [
  { id: 'all', label: '不限年级（默认顺序）', shortLabel: '不限年级', group: 'all', semesterRank: 0 },
  { id: 'j1a', label: '初一上学期', shortLabel: '初一上', group: 'junior', semesterRank: 1 },
  { id: 'j1b', label: '初一下学期', shortLabel: '初一下', group: 'junior', semesterRank: 2 },
  { id: 'j2a', label: '初二上学期', shortLabel: '初二上', group: 'junior', semesterRank: 3 },
  { id: 'j2b', label: '初二下学期', shortLabel: '初二下', group: 'junior', semesterRank: 4 },
  { id: 'j3a', label: '初三上学期', shortLabel: '初三上', group: 'junior', semesterRank: 5 },
  { id: 'j3b', label: '初三下学期', shortLabel: '初三下', group: 'junior', semesterRank: 6 },
  { id: 'g1a', label: '高一上学期', shortLabel: '高一上', group: 'senior', semesterRank: 1 },
  { id: 'g1b', label: '高一下学期', shortLabel: '高一下', group: 'senior', semesterRank: 2 },
  { id: 'g2a', label: '高二上学期', shortLabel: '高二上', group: 'senior', semesterRank: 3 },
  { id: 'g2b', label: '高二下学期', shortLabel: '高二下', group: 'senior', semesterRank: 4 },
  { id: 'g3a', label: '高三上学期', shortLabel: '高三上', group: 'senior', semesterRank: 5 },
  { id: 'g3b', label: '高三下学期', shortLabel: '高三下', group: 'senior', semesterRank: 6 }
];

const GRADE_OPTION_MAP = new Map<GradeLevel, GradeOption>(GRADE_OPTIONS.map((g) => [g.id, g]));

export function getGradeOption(gradeLevel?: GradeLevel): GradeOption {
  return GRADE_OPTION_MAP.get(gradeLevel ?? 'all') ?? GRADE_OPTIONS[0];
}

export function isGradeEnabled(gradeLevel?: GradeLevel): gradeLevel is Exclude<GradeLevel, 'all'> {
  return Boolean(gradeLevel && gradeLevel !== 'all' && GRADE_OPTION_MAP.has(gradeLevel));
}
