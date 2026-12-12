#!/usr/bin/env node
/**
 * 拾词 v2.0 词库清洗与分片迁移脚本
 * 读取 data/books/*.json（完整保留全部 10,799 条词条），输出：
 *   - public/data/manifest.json
 *   - public/data/shards/<bookId>/unit-<unitId>.json
 *   - public/data/search/<bookId>.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SOURCE_DIR = path.join(ROOT, 'data', 'books');
const OUT_DIR = path.join(ROOT, 'public', 'data');
const SHARDS_DIR = path.join(OUT_DIR, 'shards');
const SEARCH_DIR = path.join(OUT_DIR, 'search');

const BOOK_DEFS = [
  {
    id: 'gaokao',
    title: '高中英语 3500',
    shortTitle: '高中 3500',
    subject: 'english',
    tier: 'core',
    category: '高中英语',
    coverMark: '英',
    description: '覆盖高考英语课标核心词汇，含音标、高频释义、真题风格例句与常考搭配。'
  },
  {
    id: 'curated',
    title: '文言实词精讲 120',
    shortTitle: '文言精讲 120',
    subject: 'wenyan',
    tier: 'core',
    category: '高中文言',
    coverMark: '精',
    description: '高中语文核心 120 个文言实词，按六个主题精讲，与 1200 字词总书共享学习进度。'
  },
  {
    id: 'wenyan',
    title: '高中文言重点字词 1200',
    shortTitle: '文言 1200',
    subject: 'wenyan',
    tier: 'core',
    category: '高中文言',
    coverMark: '文',
    description: '200 条课内教材精讲 + 1000 条经典高频字义，含一词多义、书证出处与辨析提示。'
  },
  {
    id: 'ielts',
    title: '雅思必背词汇',
    shortTitle: '雅思必背',
    subject: 'english',
    tier: 'extension',
    category: '拓展英语',
    coverMark: '雅',
    description: '阅读与写作高频学术词汇，适合高中拔高与进阶拓展阅读。'
  },
  {
    id: 'cet4',
    title: '四级核心词汇',
    shortTitle: '四级核心',
    subject: 'english',
    tier: 'extension',
    category: '拓展英语',
    coverMark: '四',
    description: '高阶拓展英语核心词，保留原有词库完整词条。'
  },
  {
    id: 'cet6',
    title: '六级进阶词汇',
    shortTitle: '六级进阶',
    subject: 'english',
    tier: 'extension',
    category: '拓展英语',
    coverMark: '六',
    description: '高阶拓展英语进阶词，保留原有词库完整词条。'
  }
];

function extractWenyanGrammarTags(word) {
  const tags = [];
  const text = `${word.tip || ''} ${(word.meanings || []).join(' ')} ${word.pos || ''}`;
  if (/通假|同[“"「]/.test(text)) tags.push('通假字');
  if (/活用|使动|意动|作动词|作名词|作状语|名词作|形容词作|动词作/.test(text)) tags.push('词类活用');
  if (/古今异义|古义|今义/.test(text)) tags.push('古今异义');
  if (/偏义复词/.test(text)) tags.push('偏义复词');
  if (Array.isArray(word.meanings) && word.meanings.length >= 2) tags.push('一词多义');
  if (word.category === 'core') tags.push('核心实词');
  else if (word.category === 'extension') tags.push('课内拓展');
  return Array.from(new Set(tags));
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeWord(raw, bookDef) {
  const meanings = Array.isArray(raw.meanings)
    ? raw.meanings.map(cleanString).filter(Boolean)
    : [];
  const coreMeanings = Array.isArray(raw.coreMeanings) && raw.coreMeanings.length
    ? raw.coreMeanings.map(cleanString).filter(Boolean)
    : meanings.slice(0, 2);
  const extendedMeanings = Array.isArray(raw.extendedMeanings)
    ? raw.extendedMeanings.map(cleanString).filter(Boolean)
    : meanings.slice(coreMeanings.length);
  const collocations = Array.isArray(raw.collocations)
    ? raw.collocations.map(cleanString).filter(Boolean)
    : [];

  const entry = {
    id: cleanString(raw.id),
    word: cleanString(raw.word),
    subject: bookDef.subject,
    ipa: cleanString(raw.ipa),
    pos: cleanString(raw.pos),
    meanings,
    coreMeanings,
    extendedMeanings,
    unit: Number(raw.unit) || 1,
    example: cleanString(raw.example),
    translation: cleanString(raw.translation),
    collocations,
    family: cleanString(raw.family),
    tip: cleanString(raw.tip),
    level: Number(raw.level) || 1,
    category: cleanString(raw.category)
  };

  if (bookDef.subject === 'wenyan') {
    entry.grammarTags = extractWenyanGrammarTags(entry);
  }
  return entry;
}

function main() {
  fs.rmSync(SHARDS_DIR, { recursive: true, force: true });
  fs.rmSync(SEARCH_DIR, { recursive: true, force: true });
  fs.mkdirSync(SHARDS_DIR, { recursive: true });
  fs.mkdirSync(SEARCH_DIR, { recursive: true });

  const manifestBooks = [];
  let grandTotal = 0;

  for (const def of BOOK_DEFS) {
    const srcPath = path.join(SOURCE_DIR, `${def.id}.json`);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing source book file: ${srcPath}`);
    }
    const rawBook = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
    const rawWords = Array.isArray(rawBook.words) ? rawBook.words : [];
    const rawUnits = Array.isArray(rawBook.units) ? rawBook.units : [];

    const unitMap = new Map();
    for (const u of rawUnits) {
      unitMap.set(Number(u.id), {
        id: Number(u.id),
        title: cleanString(u.title) || `单元 ${u.id}`,
        subtitle: cleanString(u.subtitle || u.caption || ''),
        words: []
      });
    }

    const searchIndex = [];
    for (const rawWord of rawWords) {
      const normalized = normalizeWord(rawWord, def);
      if (!unitMap.has(normalized.unit)) {
        unitMap.set(normalized.unit, {
          id: normalized.unit,
          title: `单元 ${normalized.unit}`,
          subtitle: '',
          words: []
        });
      }
      unitMap.get(normalized.unit).words.push(normalized);
      searchIndex.push([
        normalized.id,
        normalized.word,
        normalized.ipa,
        normalized.coreMeanings.join('；') || normalized.meanings.slice(0, 2).join('；'),
        normalized.unit
      ]);
    }

    const bookShardDir = path.join(SHARDS_DIR, def.id);
    fs.mkdirSync(bookShardDir, { recursive: true });

    const unitsMeta = [];
    const sortedUnits = Array.from(unitMap.values()).sort((a, b) => a.id - b.id);
    for (const unit of sortedUnits) {
      const shardRel = `data/shards/${def.id}/unit-${unit.id}.json`;
      const shardPath = path.join(ROOT, 'public', shardRel);
      const shardPayload = {
        bookId: def.id,
        unitId: unit.id,
        title: unit.title,
        subtitle: unit.subtitle,
        words: unit.words
      };
      fs.writeFileSync(shardPath, JSON.stringify(shardPayload));
      unitsMeta.push({
        id: unit.id,
        title: unit.title,
        subtitle: unit.subtitle,
        count: unit.words.length,
        shard: shardRel
      });
    }

    const searchRel = `data/search/${def.id}.json`;
    fs.writeFileSync(path.join(ROOT, 'public', searchRel), JSON.stringify(searchIndex));

    manifestBooks.push({
      id: def.id,
      title: def.title,
      shortTitle: def.shortTitle,
      subject: def.subject,
      tier: def.tier,
      category: def.category,
      coverMark: def.coverMark,
      description: def.description,
      wordCount: rawWords.length,
      searchIndex: searchRel,
      units: unitsMeta
    });
    grandTotal += rawWords.length;
  }

  const manifest = {
    version: '2.0.0',
    generatedAt: new Date().toISOString(),
    totalWords: grandTotal,
    books: manifestBooks
  };
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

  // Copy static app icons to public/assets
  const srcAssets = path.join(ROOT, 'assets');
  const dstAssets = path.join(ROOT, 'public', 'assets');
  if (fs.existsSync(srcAssets)) {
    fs.mkdirSync(dstAssets, { recursive: true });
    for (const file of fs.readdirSync(srcAssets)) {
      fs.copyFileSync(path.join(srcAssets, file), path.join(dstAssets, file));
    }
  }

  console.log(`Migrated ${manifestBooks.length} books (${grandTotal} total words) -> public/data/manifest.json`);
}

main();
