#!/usr/bin/env node
/**
 * 文言词库阶段一清洗与同步脚本
 *
 * 职责：
 *  1. 使用核定数据源 scripts/data/wenyan-core120.mjs 更新 data/books/curated.json（120 词），
 *     同步到 data/books/wenyan.json（Unit 1–6）与 data/books/zhongkao_wenyan.json（80 词）；
 *     严格保留全部既有 word.id 与 unit 不变。
 *  2. 从 git 历史 622c696^ 还原 data/books/wenyan.json Unit 9–33（1000 拓展高频词）
 *     被误加的（如：...）腰斩残片（绝不再次使用贪婪正则切词）。
 *  3. 将明显的现代汉语释义安全分离至 modernMeanings（不删除任何原文），
 *     并给 Unit 7–33 全部标记 honest 的 reviewStatus: 'unreviewed' 与来源标签。
 *  4. 修正 public/data/wenyan-etymology.json 中矛盾义项混挂同一例句的分支（如「假」）。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WENYAN_CORE_120 } from './data/wenyan-core120.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data', 'books');
const ETYM_PATH = path.join(ROOT, 'public', 'data', 'wenyan-etymology.json');

/** 明确属于现代汉语辞书释义、非文言实词考点的判定模式（保守宁缺毋滥） */
const MODERN_MEANING_PATTERNS = [
  /人类创造物质或精神财富/,
  /劳驾/,
  /请问高寿/,
  /有何高见/,
  /跟[“"]低[”"]相对/,
  /跟[“"]无[”"]相对/,
  /跟[“"]有[”"]相对/,
  /跟[“"]上[”"]相对/,
  /跟[“"]下[”"]相对/,
  /跟[“"]前[”"]/,
  /攻下碉堡/,
  /差五元钱/,
  /差劲/,
  /潜水/,
  /潜逃/,
  /潜伏/,
  /温和/,
  /温暖/,
  /不冷不热/,
  /温酒/,
  /人类/,
  /助人为乐/,
  /一心一意/,
  /汽车|火车|飞机|电话|电视|电脑|电影|广播|自行车|摩托车|电灯|电报/,
  /公司|工厂|银行|商店|学校|医院|医生|护士|学生|老师|警察|工人|农民/,
  /社会主义|资本主义|马克思主义|哲学|经济学|物理学|化学|生物学|心理学|逻辑学/,
  /运动员|足球|篮球|排球|乒乓球|比赛成绩/,
  /塑料|水泥|玻璃|石油|汽油|柴油|橡胶|化肥/,
  /千克|公里|厘米|毫米|公顷|摄氏度|华氏度|人民币|元钱|角钱|分钱/,
  /英语|法语|俄语|日语|德语|汉语拼音/,
  /网络|软件|硬件|数据库|手机|互联网/,
  /人手一册/,
  /干事|干练|树干/,
  /一种丝织物毛葛/,
  /自然界、社会中的一切现象/,
  /能制造工具且能使用工具从事劳动的动物/,
  /以次进入/,
  /以礼相待/,
  /从事劳动/
];

function isClearlyModernMeaning(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  return MODERN_MEANING_PATTERNS.some((re) => re.test(s));
}

function formatLegacySource(author, sourceTitle) {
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

function buildCoreWord(existingWord, curatedEntry) {
  const senses = curatedEntry.senses.map((se) => {
    const isReviewed = se.reviewStatus === 'machine_reviewed' || se.reviewStatus === 'human_verified';
    const source = isReviewed ? formatLegacySource(se.author, se.sourceTitle) : '';
    return {
      meaning: se.meaning,
      example: isReviewed ? se.example : '',
      ...(isReviewed && se.translation ? { translation: se.translation } : {}),
      ...(source ? { source } : {}),
      ...(isReviewed && se.sourceTitle ? { sourceTitle: se.sourceTitle } : {}),
      ...(isReviewed && se.author ? { author: se.author } : {}),
      originSource: isReviewed ? se.originSource : '待核对-缺定本例句',
      reviewStatus: se.reviewStatus
    };
  });

  const primarySense = senses.find((se) => se.reviewStatus === 'machine_reviewed' && se.example);
  const meanings = senses.map((se) => se.meaning);
  const coreMeanings = meanings.slice(0, 2);
  const extendedMeanings = meanings.slice(2);
  const hasAnyReviewed = senses.some((se) => se.reviewStatus === 'machine_reviewed' || se.reviewStatus === 'human_verified');

  return {
    ...existingWord,
    meanings,
    coreMeanings,
    extendedMeanings,
    example: curatedEntry.example || primarySense?.example || existingWord.example || '',
    translation: curatedEntry.translation || primarySense?.translation || existingWord.translation || '',
    collocations:
      curatedEntry.collocations ||
      (primarySense?.source ? [primarySense.source] : existingWord.collocations || []),
    senseExamples: senses,
    reviewStatus: hasAnyReviewed ? 'machine_reviewed' : 'unreviewed'
  };
}

function loadPreRegressionWenyanUnits9To33() {
  try {
    const raw = execFileSync('git', ['show', '622c696^:data/books/wenyan.json'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024
    });
    const parsed = JSON.parse(raw);
    const map = new Map();
    for (const w of parsed.words || []) {
      if (w.unit >= 9) {
        map.set(w.id, w);
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function normalizeBrokenScrapedMeanings(meanings) {
  const out = [];
  for (let i = 0; i < meanings.length; i += 1) {
    let s = String(meanings[i] || '').trim();
    if (!s) continue;

    // Join split traditional-variant header like ["曆、", "厤）lì"] -> "繁体/异体：曆、厤"
    const variantTail = s.match(/^([\u4e00-\u9fff]+)[）)]\s*[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+$/i);
    if (variantTail) {
      const prev = out.length > 0 ? out[out.length - 1] : '';
      if (/^[\u4e00-\u9fff]+、$/.test(prev)) {
        out[out.length - 1] = `繁体/异体：${prev}${variantTail[1]}`;
      } else {
        out.push(`繁体/异体：${variantTail[1]}`);
      }
      continue;
    }

    // Close truncated trailing opening parenthesis (e.g. "（拔下头发来数，都难数清")
    const openCount = (s.match(/（/g) || []).length;
    const closeCount = (s.match(/）/g) || []).length;
    if (openCount > closeCount) {
      s += '）'.repeat(openCount - closeCount);
    }

    out.push(s);
  }
  return out;
}

function cleanExtendedWord(word, preRegMap) {
  const pre = preRegMap.get(word.id);
  const rawMeanings = normalizeBrokenScrapedMeanings(
    word.unit >= 9 && pre && Array.isArray(pre.meanings)
      ? pre.meanings.map((m) => String(m || '').trim()).filter(Boolean)
      : (Array.isArray(word.meanings) ? word.meanings.map((m) => String(m || '').trim()).filter(Boolean) : [])
  );

  const example = String(word.example || '').trim();
  const translation = String(word.translation || '').trim();
  const cols = Array.isArray(word.collocations) ? word.collocations.map(String) : [];
  const isShuowen = /说文/.test(example) || cols.some((c) => /说文/.test(c));
  const originSource = isShuowen ? '《说文》字书释义-待补语境例句' : '新华字典旧源-待核对';

  const modernMeanings = [];
  const classicalMeanings = [];
  for (const m of rawMeanings) {
    if (word.unit >= 9 && isClearlyModernMeaning(m)) {
      modernMeanings.push(m);
    } else {
      classicalMeanings.push(m);
    }
  }

  // Keep meanings non-empty so schema/UI never breaks; if all senses were modern,
  // copy them into modernMeanings AND keep rawMeanings intact in meanings flagged as unreviewed.
  const finalMeanings = classicalMeanings.length > 0 ? classicalMeanings : rawMeanings;
  const senseExamples = finalMeanings.map((m) => ({
    meaning: m,
    example: '',
    originSource,
    reviewStatus: 'unreviewed'
  }));

  const next = {
    ...word,
    meanings: finalMeanings,
    coreMeanings: finalMeanings.slice(0, 2),
    extendedMeanings: finalMeanings.slice(2),
    example,
    translation,
    senseExamples,
    reviewStatus: 'unreviewed'
  };

  if (modernMeanings.length > 0) {
    next.modernMeanings = modernMeanings;
  } else {
    delete next.modernMeanings;
  }

  return next;
}

function fixEtymologyConflicts() {
  const etymMap = JSON.parse(fs.readFileSync(ETYM_PATH, 'utf8'));
  // Ensure 「假」 separates 虚假/假装 from 假如/如果 so etymology graph aligns with senseExamples
  if (etymMap['假']) {
    etymMap['假'].branches = [
      { link: '借助外物或给予宽容', meaning: '借助、凭借；宽容', example: '假舟楫者，非能水也，而绝江河。《劝学》' },
      { link: '并非本有而暂借来用', meaning: '虚假、假装', example: '乃悟前狼假寐，盖以诱敌。《狼》' },
      { link: '推想假设之辞', meaning: '假如、如果', example: '假令仆伏法受诛，若九牛亡一毛。《报任安书》' },
      { link: '官吏依规暂时离岗', meaning: '假期、休假（jià）', example: '府吏闻此变，因求假暂归。《孔雀东南飞》' }
    ];
  }
  fs.writeFileSync(ETYM_PATH, JSON.stringify(etymMap, null, 2));
}

function main() {
  const preRegMap = loadPreRegressionWenyanUnits9To33();
  console.log(`[curate-wenyan] Loaded ${preRegMap.size} pre-regression Unit 9–33 entries from git 622c696^`);

  // 1. Update data/books/curated.json (120 core words)
  const curPath = path.join(BOOKS_DIR, 'curated.json');
  const curRaw = JSON.parse(fs.readFileSync(curPath, 'utf8'));
  const curatedById = new Map();
  let coreReviewedSenses = 0;
  let coreUnreviewedSenses = 0;

  const curWords = (curRaw.words || []).map((w) => {
    const entry = WENYAN_CORE_120[w.word];
    if (!entry) {
      throw new Error(`Missing WENYAN_CORE_120 entry for curated char: ${w.word} (${w.id})`);
    }
    const built = buildCoreWord(w, entry);
    for (const se of built.senseExamples) {
      if (se.reviewStatus === 'machine_reviewed' || se.reviewStatus === 'human_verified') {
        coreReviewedSenses += 1;
      } else {
        coreUnreviewedSenses += 1;
      }
    }
    curatedById.set(built.id, built);
    return built;
  });
  fs.writeFileSync(curPath, JSON.stringify({ ...curRaw, words: curWords }, null, 2));

  // 2. Update data/books/wenyan.json (Units 1–6 synced from curated; Units 7–33 restored & separated)
  const wyPath = path.join(BOOKS_DIR, 'wenyan.json');
  const wyRaw = JSON.parse(fs.readFileSync(wyPath, 'utf8'));
  let restoredGluedCount = 0;
  let modernSeparatedWords = 0;
  let modernSeparatedSenses = 0;

  const wyWords = (wyRaw.words || []).map((w) => {
    if (w.unit <= 6 && curatedById.has(w.id)) {
      const c = curatedById.get(w.id);
      return { ...c, unit: w.unit };
    }
    const hadGlued = (w.meanings || []).some((m) => String(m).includes('（如：'));
    const cleaned = cleanExtendedWord(w, preRegMap);
    if (hadGlued && !(cleaned.meanings || []).some((m) => String(m).includes('（如：'))) {
      restoredGluedCount += 1;
    }
    if (cleaned.modernMeanings?.length) {
      modernSeparatedWords += 1;
      modernSeparatedSenses += cleaned.modernMeanings.length;
    }
    return cleaned;
  });
  fs.writeFileSync(wyPath, JSON.stringify({ ...wyRaw, words: wyWords }, null, 2));

  // 3. Sync data/books/zhongkao_wenyan.json (80 words, keeping exact existing IDs & units)
  const zkPath = path.join(BOOKS_DIR, 'zhongkao_wenyan.json');
  const zkRaw = JSON.parse(fs.readFileSync(zkPath, 'utf8'));
  const zkWords = (zkRaw.words || []).map((w) => {
    const c = curatedById.get(w.id);
    if (!c) {
      throw new Error(`zhongkao_wenyan word id not found in curated.json: ${w.id}`);
    }
    return { ...c, unit: w.unit };
  });
  fs.writeFileSync(zkPath, JSON.stringify({ ...zkRaw, words: zkWords }, null, 2));

  // 4. Fix etymology graph conflict(s)
  fixEtymologyConflicts();

  console.log('[curate-wenyan] Complete:', {
    curatedWords: curWords.length,
    coreReviewedSenses,
    coreUnreviewedSenses,
    zhongkaoSynced: zkWords.length,
    wenyanTotal: wyWords.length,
    restoredGluedWords: restoredGluedCount,
    modernSeparatedWords,
    modernSeparatedSenses
  });
}

main();
