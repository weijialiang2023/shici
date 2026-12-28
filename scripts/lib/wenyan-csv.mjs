/**
 * 文言实词人工审校表 CSV（RFC 4180 + UTF-8 BOM）序列化/解析与回导校验纯函数
 */

export const WENYAN_CSV_COLUMNS = [
  'wordId',
  'word',
  'pinyin',
  'senseIndex',
  'meaning',
  'example',
  'translation',
  'sourceTitle',
  'author',
  'originSource',
  'reviewStatus',
  'modernMeanings',
  'teacherDecision',
  'teacherNote'
];

export function escapeCsvCell(value) {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeWenyanReviewCsv(words, options = {}) {
  const rows = [];
  for (const w of words) {
    const senses = Array.isArray(w.senseExamples) && w.senseExamples.length > 0
      ? w.senseExamples
      : (w.meanings || []).map((m) => ({
          meaning: m,
          example: '',
          translation: '',
          sourceTitle: '',
          author: '',
          originSource: '',
          reviewStatus: 'unreviewed'
        }));
    const modernStr = Array.isArray(w.modernMeanings) ? w.modernMeanings.join(' | ') : '';

    senses.forEach((se, idx) => {
      rows.push({
        wordId: w.id,
        word: w.word,
        pinyin: w.ipa || '',
        senseIndex: idx,
        meaning: se.meaning || '',
        example: se.example || '',
        translation: se.translation || '',
        sourceTitle: se.sourceTitle || '',
        author: se.author || '',
        originSource: se.originSource || '',
        reviewStatus: se.reviewStatus || 'unreviewed',
        modernMeanings: idx === 0 ? modernStr : '',
        teacherDecision: '',
        teacherNote: ''
      });
    });
  }

  if (options.sortUnreviewedFirst !== false) {
    rows.sort((a, b) => {
      const rank = (s) => (s === 'unreviewed' ? 0 : s === 'machine_reviewed' ? 1 : 2);
      const diff = rank(a.reviewStatus) - rank(b.reviewStatus);
      if (diff !== 0) return diff;
      if (a.wordId !== b.wordId) return a.wordId.localeCompare(b.wordId, 'zh-CN');
      return a.senseIndex - b.senseIndex;
    });
  }

  const lines = [WENYAN_CSV_COLUMNS.join(',')];
  for (const r of rows) {
    lines.push(WENYAN_CSV_COLUMNS.map((col) => escapeCsvCell(r[col])).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** RFC 4180 CSV parser supporting UTF-8 BOM, quoted commas, doubled quotes, and embedded newlines */
export function parseCsvRows(csvText) {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const records = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  const nonEmpty = records.filter((r) => r.some((cell) => cell.length > 0));
  if (nonEmpty.length === 0) return [];

  const header = nonEmpty[0].map((h) => h.trim());
  const out = [];
  for (let r = 1; r < nonEmpty.length; r += 1) {
    const cells = nonEmpty[r];
    const obj = {};
    for (let c = 0; c < header.length; c += 1) {
      obj[header[c]] = cells[c] ?? '';
    }
    obj.__rowNumber = r + 1;
    out.push(obj);
  }
  return out;
}

export function normalizeTeacherDecision(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'keep';
  if (['approve', 'approved', 'pass', 'ok', '通过', '审定', '已审定', '人工审定'].includes(s)) {
    return 'approve';
  }
  if (['edit', 'modify', 'updated', '修改', '修改后通过'].includes(s)) {
    return 'edit';
  }
  if (['reject', 'pending', 'unreviewed', '打回', '退回', '待审核', '存疑'].includes(s)) {
    return 'reject';
  }
  return 'unknown';
}

function formatSourceDisplay(author, sourceTitle) {
  const a = String(author || '').trim();
  const t = String(sourceTitle || '').trim();
  if (!a && !t) return '';
  if (!a || a === t) return t;
  const aBare = a.replace(/[《》]/g, '');
  const tBare = t.replace(/[《》]/g, '');
  if (tBare.includes(aBare)) return t;
  if (a.startsWith('《') && a.endsWith('》') && t.startsWith('《') && t.endsWith('》')) {
    return `《${aBare}·${tBare}》`;
  }
  return `${a}${t}`;
}

/**
 * 将解析后的 CSV 行应用到词条数组副本上（返回新数组与错误明细，不修改原对象）。
 */
export function applyReviewCsvToWords(words, csvRows) {
  const cloned = words.map((w) => ({
    ...w,
    meanings: Array.isArray(w.meanings) ? w.meanings.slice() : [],
    senseExamples: Array.isArray(w.senseExamples) ? w.senseExamples.map((s) => ({ ...s })) : []
  }));
  const byId = new Map(cloned.map((w) => [w.id, w]));
  const errors = [];
  let appliedCount = 0;
  let humanVerifiedCount = 0;
  let rejectedCount = 0;

  for (const row of csvRows) {
    const rowNo = row.__rowNumber ?? '?';
    const wordId = String(row.wordId || '').trim();
    const senseIndex = Number(row.senseIndex);
    const decision = normalizeTeacherDecision(row.teacherDecision);

    if (decision === 'unknown') {
      errors.push(`第 ${rowNo} 行（${wordId}）：无法识别的 teacherDecision「${row.teacherDecision}」，仅支持 通过/修改/待审核 或留空`);
      continue;
    }
    const target = byId.get(wordId);
    if (!target) {
      errors.push(`第 ${rowNo} 行：未找到词条 wordId=${wordId}`);
      continue;
    }
    if (!Number.isInteger(senseIndex) || senseIndex < 0 || senseIndex >= target.senseExamples.length) {
      errors.push(`第 ${rowNo} 行（${wordId}）：无效义项序号 senseIndex=${row.senseIndex}`);
      continue;
    }

    const current = target.senseExamples[senseIndex];
    const nextMeaning = String(row.meaning || '').trim() || current.meaning;
    const nextExample = decision === 'reject' ? '' : String(row.example ?? current.example).trim();
    const nextTranslation = decision === 'reject' ? '' : String(row.translation ?? current.translation ?? '').trim();
    const nextSourceTitle = decision === 'reject' ? '' : String(row.sourceTitle ?? current.sourceTitle ?? '').trim();
    const nextAuthor = decision === 'reject' ? '' : String(row.author ?? current.author ?? '').trim();
    const nextOriginSource =
      String(row.originSource ?? current.originSource ?? '').trim() ||
      (decision === 'approve' || decision === 'edit' ? '语文教师人工审定' : '待核对-缺定本例句');

    const nextStatus =
      decision === 'approve' || decision === 'edit'
        ? 'human_verified'
        : decision === 'reject'
          ? 'unreviewed'
          : (current.reviewStatus || 'unreviewed');

    const changed =
      nextMeaning !== current.meaning ||
      nextExample !== (current.example || '') ||
      nextTranslation !== (current.translation || '') ||
      nextSourceTitle !== (current.sourceTitle || '') ||
      nextAuthor !== (current.author || '') ||
      nextStatus !== (current.reviewStatus || 'unreviewed');

    if (changed || decision !== 'keep') {
      const updatedSense = {
        meaning: nextMeaning,
        example: nextExample,
        ...(nextTranslation ? { translation: nextTranslation } : {}),
        ...(formatSourceDisplay(nextAuthor, nextSourceTitle)
          ? { source: formatSourceDisplay(nextAuthor, nextSourceTitle) }
          : {}),
        ...(nextSourceTitle ? { sourceTitle: nextSourceTitle } : {}),
        ...(nextAuthor ? { author: nextAuthor } : {}),
        originSource: nextOriginSource,
        reviewStatus: nextStatus
      };
      target.senseExamples[senseIndex] = updatedSense;
      target.meanings[senseIndex] = nextMeaning;
      appliedCount += 1;
      if (nextStatus === 'human_verified') humanVerifiedCount += 1;
      if (decision === 'reject') rejectedCount += 1;
    }
  }

  // Recompute rolled-up word metadata cleanly
  for (const w of cloned) {
    w.coreMeanings = w.meanings.slice(0, 2);
    w.extendedMeanings = w.meanings.slice(2);
    const statuses = w.senseExamples.map((s) => s.reviewStatus || 'unreviewed');
    if (statuses.length > 0 && statuses.every((s) => s === 'human_verified')) {
      w.reviewStatus = 'human_verified';
    } else if (statuses.some((s) => s === 'human_verified' || s === 'machine_reviewed')) {
      w.reviewStatus = 'machine_reviewed';
    } else {
      w.reviewStatus = 'unreviewed';
    }
  }

  return { words: cloned, errors, appliedCount, humanVerifiedCount, rejectedCount };
}
