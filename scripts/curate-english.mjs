#!/usr/bin/env node
/**
 * 阶段二英语词库精校与跨词书同步脚本
 *
 * 职责：
 *  1. 对 4 本主英语词书（gaokao / cet4 / cet6 / ielts）应用确定性精校补丁：
 *     - 按学段排序常用义在前；
 *     - 生僻/专业义项降级至 obscureMeanings（保留不删，排除测验）；
 *     - 清洗搭配中的【】/◎噪音、内嵌词性标记与截断标点；
 *  2. 对 ielts 中 183 条历史模板例句（In class, we practiced / Our teacher asked us to use）：
 *     - 若 gaokao / cet4 / cet6 同 ID 存在真实非模板例句，直接复用（零编造）；
 *     - 其余仍为模板例句的词条诚实标记 contentFlags: ['template-example-pending']；
 *  3. 将同 canonical ID 的精校字段同步到 4 本衍生英语词书（zhongkao / cambridge_pet / cambridge_ielts / toefl）；
 *  4. 严格保持 8 本英语词书各自的词条列表与 word.id 100% 不变，绝不触碰任何文言词书。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGLISH_STAGE2_PATCHES } from './data/english-stage2-patches.mjs';
import { IELTS_CURATED_EXAMPLES } from './data/ielts-curated-examples.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data', 'books');

const PRIMARY_EN = ['gaokao', 'cet4', 'cet6', 'ielts'];
const DERIVED_EN = ['zhongkao', 'cambridge_pet', 'cambridge_ielts', 'toefl'];
const TEMPLATE_RE = /In class, we practiced|Our teacher asked us to use/i;

function cleanCollocationNoise(col) {
  return String(col || '')
    .replace(/◎\s*/g, '')
    .replace(/【([^】]+)】/g, '（$1）')
    .replace(/\[([^\]]+)\]/g, '（$1）')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanTranslationPunct(tr) {
  let s = String(tr || '').trim();
  s = s.replace(/；$/, '。');
  return s;
}

function applyWordPatch(word, patch) {
  const next = { ...word };
  if (patch.pos !== undefined) next.pos = patch.pos;
  if (patch.meanings !== undefined) {
    next.meanings = patch.meanings.slice();
    next.coreMeanings = patch.meanings.slice(0, 2);
    next.extendedMeanings = patch.extendedMeanings
      ? patch.extendedMeanings.slice()
      : patch.meanings.slice(2);
  } else if (patch.extendedMeanings !== undefined) {
    next.extendedMeanings = patch.extendedMeanings.slice();
  }
  if (patch.obscureMeanings !== undefined) {
    next.obscureMeanings = patch.obscureMeanings.slice();
  }
  if (patch.example !== undefined) next.example = patch.example;
  if (patch.translation !== undefined) next.translation = patch.translation;
  if (patch.collocations !== undefined) next.collocations = patch.collocations.slice();
  return next;
}

function cleanMeaningNoise(m) {
  return String(m || '')
    .replace(/"+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeEnglishWord(word) {
  let next = { ...word };
  const patch = ENGLISH_STAGE2_PATCHES[next.id];
  if (patch) {
    next = applyWordPatch(next, patch);
  }

  // Strip stray double quotes and excess whitespace from meanings across all books
  if (Array.isArray(next.meanings)) {
    const cleanedMeanings = next.meanings.map(cleanMeaningNoise).filter(Boolean);
    if (cleanedMeanings.join('\n') !== next.meanings.join('\n')) {
      next.meanings = cleanedMeanings;
      next.coreMeanings = cleanedMeanings.slice(0, 2);
      next.extendedMeanings = cleanedMeanings.slice(2);
    }
  }

  // Deduplicate exact repeated meanings while preserving order
  if (Array.isArray(next.meanings) && next.meanings.length > 1) {
    const seen = new Set();
    const deduped = [];
    for (const m of next.meanings) {
      const clean = String(m || '').trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      deduped.push(clean);
    }
    if (deduped.length !== next.meanings.length) {
      next.meanings = deduped;
      next.coreMeanings = deduped.slice(0, 2);
      next.extendedMeanings = deduped.slice(2);
    }
  }

  // Clean dictionary bracket noise from collocations
  if (Array.isArray(next.collocations)) {
    next.collocations = next.collocations.map(cleanCollocationNoise).filter(Boolean);
  }

  // Clean trailing semicolon in translation
  if (typeof next.translation === 'string') {
    next.translation = cleanTranslationPunct(next.translation);
  }

  return next;
}

function main() {
  const loaded = {};
  for (const name of PRIMARY_EN) {
    loaded[name] = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, `${name}.json`), 'utf8'));
  }

  // Build trusted non-template example donor pool from gaokao / cet4 / cet6
  const donorExamples = new Map();
  for (const name of ['gaokao', 'cet4', 'cet6']) {
    for (const w of loaded[name].words || []) {
      const ex = String(w.example || '').trim();
      const tr = String(w.translation || '').trim();
      if (ex && tr && !TEMPLATE_RE.test(ex) && !donorExamples.has(w.id)) {
        donorExamples.set(w.id, { example: ex, translation: tr });
      }
    }
  }

  let patchedCount = 0;
  let reusedTemplates = 0;
  let remainingTemplates = 0;
  const canonicalById = new Map();

  for (const name of PRIMARY_EN) {
    const raw = loaded[name];
    const updatedWords = (raw.words || []).map((w) => {
      const before = JSON.stringify(w);
      let next = sanitizeEnglishWord(w);

      // Replace template placeholder examples with curated or donor authentic examples
      const curatedEx = IELTS_CURATED_EXAMPLES[next.id];
      const hasTemplateFlag =
        Array.isArray(next.contentFlags) && next.contentFlags.includes('template-example-pending');
      if (TEMPLATE_RE.test(String(next.example || '')) || (hasTemplateFlag && curatedEx)) {
        const replacement = curatedEx || donorExamples.get(next.id);
        if (replacement) {
          next.example = replacement.example;
          next.translation = replacement.translation;
          if (Array.isArray(next.contentFlags)) {
            next.contentFlags = next.contentFlags.filter(
              (f) => f !== 'template-example-pending' && f !== 'fallback-example'
            );
            if (next.contentFlags.length === 0) delete next.contentFlags;
          }
          reusedTemplates += 1;
        } else {
          const flags = new Set(Array.isArray(next.contentFlags) ? next.contentFlags : []);
          flags.add('template-example-pending');
          next.contentFlags = Array.from(flags);
          remainingTemplates += 1;
        }
      }

      if (JSON.stringify(next) !== before) patchedCount += 1;
      if (!canonicalById.has(next.id)) canonicalById.set(next.id, next);
      return next;
    });

    loaded[name] = { ...raw, words: updatedWords };
    fs.writeFileSync(path.join(BOOKS_DIR, `${name}.json`), JSON.stringify(loaded[name], null, 2));
  }

  // Sync patches and donor cleanups into derived English books preserving exact ID sets & unit numbers
  let derivedUpdated = 0;
  for (const name of DERIVED_EN) {
    const p = path.join(BOOKS_DIR, `${name}.json`);
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    const updatedWords = (raw.words || []).map((w) => {
      let next = sanitizeEnglishWord(w);
      const curatedEx = IELTS_CURATED_EXAMPLES[next.id];
      const hasTemplateFlag =
        Array.isArray(next.contentFlags) && next.contentFlags.includes('template-example-pending');
      if (TEMPLATE_RE.test(String(next.example || '')) || (hasTemplateFlag && curatedEx)) {
        const replacement = curatedEx || donorExamples.get(next.id);
        if (replacement) {
          next.example = replacement.example;
          next.translation = replacement.translation;
          if (Array.isArray(next.contentFlags)) {
            next.contentFlags = next.contentFlags.filter(
              (f) => f !== 'template-example-pending' && f !== 'fallback-example'
            );
            if (next.contentFlags.length === 0) delete next.contentFlags;
          }
        } else {
          const flags = new Set(Array.isArray(next.contentFlags) ? next.contentFlags : []);
          flags.add('template-example-pending');
          next.contentFlags = Array.from(flags);
        }
      }
      if (JSON.stringify(next) !== JSON.stringify(w)) derivedUpdated += 1;
      return next;
    });
    fs.writeFileSync(p, JSON.stringify({ ...raw, words: updatedWords }));
  }

  console.log('[curate-english] Complete:', {
    primaryPatchedWords: patchedCount,
    derivedUpdatedWords: derivedUpdated,
    reusedTemplatesFromVerifiedBooks: reusedTemplates,
    remainingIeltsTemplatePending: remainingTemplates
  });
}

main();
