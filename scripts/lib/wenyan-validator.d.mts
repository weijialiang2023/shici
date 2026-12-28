export function inspectWenyanEntry(
  bookId: string,
  relativeFile: string,
  wordObj: Record<string, unknown>
): {
  errors: Array<{ file: string; bookId: string; id: string; word: string; rule: string; reason: string }>;
  warnings: Array<{ file: string; bookId: string; id: string; word: string; rule: string; reason: string }>;
  stats: { reviewedSenses: number; humanVerifiedSenses: number; unreviewedSenses: number; modernMeanings: number };
}
export function inspectWenyanCrossBookConsistency(
  curatedData: { words: Array<Record<string, unknown>> },
  zhongkaoData: { words: Array<Record<string, unknown>> },
  wenyanData: { words: Array<Record<string, unknown>> }
): Array<{ file: string; bookId: string; id: string; word: string; rule: string; reason: string }>
export function exampleContainsWenyanChar(targetChar: string, meaning: string, example: string): boolean
