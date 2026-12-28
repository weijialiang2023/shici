export type Subject = 'english' | 'wenyan';
export type BookTier = 'core' | 'extension';
export type BookStage = 'junior' | 'senior' | 'cambridge' | 'university';
export type WenyanReviewStatus = 'unreviewed' | 'machine_reviewed' | 'human_verified';

export interface WenyanSenseExample {
  meaning: string;
  example: string;
  translation?: string;
  source?: string;
  sourceTitle?: string;
  author?: string;
  originSource?: string;
  reviewStatus?: WenyanReviewStatus;
}

export interface VocabWord {
  id: string;
  word: string;
  subject: Subject;
  ipa: string;
  pos: string;
  meanings: string[];
  coreMeanings: string[];
  extendedMeanings: string[];
  obscureMeanings?: string[];
  modernMeanings?: string[];
  reviewStatus?: WenyanReviewStatus;
  contentFlags?: string[];
  unit: number;
  example: string;
  translation: string;
  collocations: string[];
  family: string;
  tip: string;
  level: number;
  category: string;
  grammarTags?: string[];
  senseExamples?: WenyanSenseExample[];
}

export interface UnitMeta {
  id: number;
  title: string;
  subtitle: string;
  count: number;
  shard: string;
}

export interface BookMeta {
  id: string;
  title: string;
  shortTitle: string;
  subject: Subject;
  tier: BookTier;
  stage: BookStage;
  category: string;
  coverMark: string;
  description: string;
  wordCount: number;
  searchIndex: string;
  overlaps?: Record<string, number>;
  units: UnitMeta[];
}

/** Compact membership bitmask map for showing learned-word overlap across all 11 books */
export interface WordBookMembershipMap {
  books: string[];
  membership: Record<string, number>;
}

export interface VocabManifest {
  version: string;
  generatedAt: string;
  totalWords: number;
  books: BookMeta[];
}

export interface UnitShard {
  bookId: string;
  unitId: number;
  title: string;
  subtitle: string;
  words: VocabWord[];
}

/** Compact tuple: [id, word, ipa, primaryMeaning, unit] */
export type SearchTuple = [string, string, string, string, number];

export type ReviewRating = 1 | 2 | 3 | 4;
export type CardState = 'new' | 'learning' | 'review' | 'mastered';

export interface WordProgress {
  wordId: string;
  bookId: string;
  state: CardState;
  reps: number;
  lapses: number;
  easeFactor: number;
  intervalDays: number;
  dueAt: string;
  lastReviewedAt: string | null;
  updatedAt: string;
  dirty: 0 | 1;
}

export interface VocabBookEntry {
  wordId: string;
  bookId: string;
  isFavorite: boolean;
  isMistake: boolean;
  mistakeCount: number;
  note: string;
  updatedAt: string;
  favoriteUpdatedAt?: string;
  mistakeUpdatedAt?: string;
  noteUpdatedAt?: string;
  dirty: 0 | 1;
}

export interface StudyLog {
  dateKey: string;
  learnedCount: number;
  reviewedCount: number;
  againCount: number;
  hardCount: number;
  goodCount: number;
  easyCount: number;
  seconds: number;
  updatedAt: string;
  dirty: 0 | 1;
}

export type ThemePreference = 'system' | 'light' | 'dark';
export type StudyMode = 'flashcard' | 'qa';
export type GradeLevel =
  | 'all'
  | 'j1a'
  | 'j1b'
  | 'j2a'
  | 'j2b'
  | 'j3a'
  | 'j3b'
  | 'g1a'
  | 'g1b'
  | 'g2a'
  | 'g2b'
  | 'g3a'
  | 'g3b';

export interface UserSettings {
  activeBookId: string;
  activeExamMode?: string;
  studyMode?: StudyMode;
  gradeLevel?: GradeLevel;
  dailyGoal: number;
  dailyReviewCap: number;
  theme: ThemePreference;
  voiceGender: 'female' | 'male';
  voiceRate: number;
  autoSpeak: boolean;
}

export type ExamModeKind = 'all' | 'priority' | 'expression';

export interface ExamModeDefinition {
  id: string;
  label: string;
  kind: ExamModeKind;
  packKey?: string;
  priorityListKey?: string;
  priorityWords?: string[];
  useSecondaryBoost?: boolean;
  grammarFilter?: 'tongjia' | 'huoyong' | 'all_tags';
  posHints?: string[];
}

export interface ExamPackItem {
  id: string;
  expression: string;
  usageTag: string;
  meaning: string;
  example: string;
  translation: string;
  upgradeTip?: string;
  collocations?: string[];
}

export interface SecondaryMeaningEntry {
  word: string;
  commonMeaning: string;
  secondaryMeaning: string;
  examExample: string;
}

export interface CalibrationSample {
  wordId: string;
  subject: Subject;
  band: number;
  known: boolean;
  testedAt: number;
}

/** Compact tuple: [wordId, word, ipa, primaryMeaning] */
export type CalibrationPoolTuple = [string, string, string, string];

export interface VocabBandsData {
  version: string;
  english: {
    foundationSize: number;
    bandSizes: Record<'1' | '2' | '3' | '4', number>;
    wordBand: Record<string, 1 | 2 | 3 | 4>;
    calibrationPools: Record<'1' | '2' | '3' | '4', CalibrationPoolTuple[]>;
  };
  wenyan: {
    bandSizes: Record<'1' | '2' | '3', number>;
    wordBand: Record<string, 1 | 2 | 3>;
    calibrationPools: Record<'1' | '2' | '3', CalibrationPoolTuple[]>;
  };
}

export interface WenyanEtymologyBranch {
  link: string;
  meaning: string;
  example: string;
}

export interface WenyanEtymologyEntry {
  char: string;
  originHint: string;
  rootMeaning: string;
  branches: WenyanEtymologyBranch[];
}

export interface WordMediaRecord {
  wordId: string;
  customImage?: string;
  wikiImageUrl?: string;
  wikiExtract?: string;
  wikiBlocked?: boolean;
  updatedAt: number;
}

export interface SenseProgressRecord {
  key: string; // `${wordId}#${senseIndex}`
  wordId: string;
  senseIndex: number;
  meaning: string;
  reps: number;
  lapses: number;
  lastResult: 'ok' | 'wrong';
  updatedAt: string;
}

export interface ReviewEventRecord {
  id?: number;
  wordId: string;
  bookId: string;
  dateKey: string;
  rating: ReviewRating;
  elapsedDays: number;
  createdAt: string;
}

export interface ReviewUndoSnapshot {
  wordId: string;
  bookId: string;
  dateKey: string;
  prevProgress: WordProgress | null;
  prevVocab: VocabBookEntry | null;
  prevLog: StudyLog | null;
  prevSense: SenseProgressRecord | null;
  senseKey: string | null;
  eventId: number | null;
}
