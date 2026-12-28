export const WENYAN_CSV_COLUMNS: string[];
export function escapeCsvCell(value: unknown): string;
export function serializeWenyanReviewCsv(
  words: Array<Record<string, unknown>>,
  options?: { sortUnreviewedFirst?: boolean }
): string;
export function parseCsvRows(csvText: string): Array<Record<string, string | number>>;
export function normalizeTeacherDecision(raw: unknown): 'approve' | 'edit' | 'reject' | 'keep' | 'unknown';
export function applyReviewCsvToWords(
  words: Array<Record<string, unknown>>,
  csvRows: Array<Record<string, string | number>>
): {
  words: Array<Record<string, unknown>>;
  errors: string[];
  appliedCount: number;
  humanVerifiedCount: number;
  rejectedCount: number;
}
