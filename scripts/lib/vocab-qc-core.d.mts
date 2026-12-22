export interface VocabQcFinding {
  file: string;
  bookId: string;
  id: string;
  word: string;
  rule: string;
  reason: string;
}

export interface BookQcResult {
  bookId: string;
  file: string;
  totalWords: number;
  errors: VocabQcFinding[];
  warnings: VocabQcFinding[];
}

export declare const ENGLISH_BOOKS: Set<string>;
export declare const WENYAN_BOOKS: Set<string>;
export declare function buildEnglishWordForms(rawWord: string): string[];
export declare function englishExampleHasTarget(wordRaw: string, example: string): boolean;
export declare function validateEnglishIpa(ipaRaw: string): string | null;
export declare function validateWenyanPinyin(pinyinRaw: string): string | null;
export declare function inspectBookData(
  bookId: string,
  relativeFile: string,
  rawData: unknown
): BookQcResult;
