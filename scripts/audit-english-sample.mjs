#!/usr/bin/env node
/**
 * 阶段二英语词库分层抽检脚本（每本固定种子抽检 100 词，共 800 词）
 *
 * 验收指标：
 *  - 严重错误（target = 0）：缺/错音标、空译文、例句不含目标词、内嵌词性、
 *    未清洗【】/◎噪音、重复释义、括号不匹配、化学元素等生僻义混在 coreMeanings；
 *  - 轻微错误（target < 2%）：模板例句（In class, we practiced / Our teacher asked us to use）、
 *    过短片段（< 4 词）、译文末尾多余分号。
 *
 * 用法：
 *   node scripts/audit-english-sample.mjs
 *   node scripts/audit-english-sample.mjs --strict   # 严重>0 或轻微>=2% 时非零退出
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { englishExampleHasTarget, validateEnglishIpa } from './lib/vocab-qc-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data', 'books');

const EN_BOOKS = [
  'zhongkao',
  'gaokao',
  'cambridge_pet',
  'cambridge_ielts',
  'ielts',
  'toefl',
  'cet4',
  'cet6'
];

const SAMPLE_SIZE = 100;
const SEED = 20261228;
const TEMPLATE_RE = /In class, we practiced|Our teacher asked us to use/i;
const OBSCURE_IN_CORE_RE = /一种元素|化学元素|原子序数|（古）|\(古\)|〈古〉|【古】/;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleWords(words, count, rng) {
  if (words.length <= count) return words.slice();
  const pool = words.slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function checkWord(w) {
  const severe = [];
  const minor = [];
  const ipaErr = validateEnglishIpa(w.ipa);
  if (ipaErr) severe.push(`bad_ipa: ${ipaErr}`);
  if (!String(w.translation || '').trim()) severe.push('empty_translation');
  if (!String(w.example || '').trim()) severe.push('empty_example');
  else if (!englishExampleHasTarget(w.word, w.example)) severe.push('missing_target');

  const meanings = Array.isArray(w.meanings) ? w.meanings : [];
  if (meanings.length === 0) severe.push('empty_meanings');
  if (meanings.length !== new Set(meanings).size) severe.push('dup_meaning');
  for (const m of meanings) {
    if (/(?:^|\s)(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|abbr)\.\s/.test(m)) {
      severe.push(`embed_pos: ${m}`);
    }
    if ((m.match(/[(（]/g) || []).length !== (m.match(/[)）]/g) || []).length) {
      severe.push(`unmatched_paren: ${m}`);
    }
  }
  for (const cm of w.coreMeanings || []) {
    if (OBSCURE_IN_CORE_RE.test(cm)) severe.push(`obscure_in_core: ${cm}`);
  }
  if (/【|】|◎/.test(String(w.translation || ''))) severe.push('tr_noise');
  for (const c of w.collocations || []) {
    if (/【|】|◎/.test(String(c || ''))) severe.push('col_noise');
  }

  // Minor issues
  const ex = String(w.example || '').trim();
  const tr = String(w.translation || '').trim();
  if (TEMPLATE_RE.test(ex)) {
    minor.push('template_example');
  } else if (ex && ex.split(/\s+/).length < 4) {
    minor.push(`short_example(${ex})`);
  }
  if (/；$/.test(tr)) minor.push('trailing_semicolon');

  return { severe, minor };
}

function main() {
  const strict = process.argv.includes('--strict');
  const rng = mulberry32(SEED);

  console.log('| 词书 | 总词数 | 抽检数 | 严重错误 | 轻微错误 | 轻微率 | 结论 |');
  console.log('|---|---:|---:|---:|---:|---:|---|');

  let anyFail = false;
  const details = [];
  for (const bookId of EN_BOOKS) {
    const raw = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, `${bookId}.json`), 'utf8'));
    const words = raw.words || [];
    const sample = sampleWords(words, SAMPLE_SIZE, rng);
    let severeWords = 0;
    let minorWords = 0;
    const sampleMinorList = [];
    const sampleSevereList = [];

    for (const w of sample) {
      const { severe, minor } = checkWord(w);
      if (severe.length > 0) {
        severeWords += 1;
        sampleSevereList.push({ id: w.id, severe });
      }
      if (minor.length > 0) {
        minorWords += 1;
        sampleMinorList.push({ id: w.id, minor });
      }
    }

    const minorPct = ((minorWords / sample.length) * 100).toFixed(1);
    const pass = severeWords === 0 && minorWords / sample.length < 0.02;
    if (!pass) anyFail = true;

    console.log(
      `| ${bookId} | ${words.length} | ${sample.length} | ${severeWords} | ${minorWords} | ${minorPct}% | ${pass ? '达标' : '待补'} |`
    );
    if (sampleSevereList.length || sampleMinorList.length) {
      details.push({ bookId, sampleSevereList, sampleMinorList });
    }
  }

  if (details.length > 0) {
    console.log('\n抽检明细：');
    for (const d of details) {
      console.log(`- ${d.bookId}:`);
      for (const s of d.sampleSevereList) console.log(`  [严重] ${s.id}: ${s.severe.join(', ')}`);
      for (const m of d.sampleMinorList) console.log(`  [轻微] ${m.id}: ${m.minor.join(', ')}`);
    }
  }

  if (strict && anyFail) process.exit(1);
}

main();
