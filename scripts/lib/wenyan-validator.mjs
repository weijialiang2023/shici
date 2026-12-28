/**
 * 文言实词专项校验引擎（纯函数，供 scripts/qc-vocab.mjs 与 Vitest 复用）
 *
 * 检查规则：
 *  1. 例句必须包含目标字（允许在义项明示通假时命中白名单异体字）；
 *  2. 同一字的不同义项严禁复用同一条例句；
 *  3. 已审核义项（machine_reviewed / human_verified）必须齐备：
 *     meaning / example / translation / sourceTitle / originSource，
 *     且严禁引用《说文》字书作为语境例句，严禁含“待人工核对”；
 *  4. 严禁文本粘连/腰斩残片（如 `（如：...）` 异常切词、未闭合括号、抓取残留）；
 *  5. 已审核义项严禁混入典型现代汉语释义（如“请问高寿”“差五元钱”“攻下碉堡”等）；
 *  6. 跨词书一致性校验（curated / zhongkao_wenyan / wenyan Unit 1–6 同 id 同步）。
 */

/** 允许在义项明确标注通假/同字时匹配的异体/通假字白名单 */
export const ALLOWED_WENYAN_VARIANTS = {
  说: ['悦'],
  被: ['披'],
  反: ['返'],
  倍: ['背'],
  知: ['智'],
  曾: ['增'],
  要: ['邀'],
  坐: ['座'],
  亡: ['无'],
  衡: ['横'],
  属: ['嘱'],
  内: ['纳'],
  畔: ['叛'],
  见: ['现'],
  惠: ['慧'],
  蚤: ['早'],
  奉: ['捧'],
  禽: ['擒']
};

/** 典型现代汉语释义检测规则（已审核义项中命中即报错；未审义项提示警告） */
export const MODERN_CHINESE_CUE_PATTERNS = [
  /人类创造物质或精神财富/,
  /劳驾/,
  /请问高寿/,
  /有何高见/,
  /跟[“"]低[”"]相对/,
  /攻下碉堡/,
  /差五元钱/,
  /差劲/,
  /潜水/,
  /潜逃/,
  /汽车|火车|飞机|电话|电视|电脑|电影|广播|自行车|手机|互联网/
];

const MID_WORD_GLUED_RU_RE = /[，,][^，,（）()\s]{1,2}（如：/;
const SHUOWEN_RE = /说文解字|《说文》|説文/;

function normalizeQuote(text) {
  return String(text || '')
    .trim()
    .replace(/[\s，,。；;：:！!？?“”"'‘’、（）()]/g, '');
}

function hasBalancedParens(text) {
  let depth = 0;
  for (const ch of String(text || '')) {
    if (ch === '（' || ch === '(') depth += 1;
    else if (ch === '）' || ch === ')') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

export function exampleContainsWenyanChar(targetChar, meaning, example) {
  const ch = String(targetChar || '').trim();
  const ex = String(example || '').trim();
  if (!ch || !ex) return false;
  if (ex.includes(ch)) return true;

  const variants = ALLOWED_WENYAN_VARIANTS[ch];
  if (variants && /(?:同|通)[“"「]/.test(String(meaning || ''))) {
    return variants.some((v) => ex.includes(v));
  }
  return false;
}

export function isReviewedWenyanSense(sense) {
  const status = sense?.reviewStatus;
  return status === 'machine_reviewed' || status === 'human_verified';
}

/**
 * 校验单条文言词条的义项质量、重复例句、残缺字段、粘连文本与现代义混入。
 * @returns {{ errors: Array<object>, warnings: Array<object>, stats: { reviewedSenses: number, humanVerifiedSenses: number, unreviewedSenses: number, modernMeanings: number } }}
 */
export function inspectWenyanEntry(bookId, relativeFile, wordObj) {
  const errors = [];
  const warnings = [];
  const id = String(wordObj?.id || '(无 id)').trim();
  const word = String(wordObj?.word || '').trim();
  const stats = {
    reviewedSenses: 0,
    humanVerifiedSenses: 0,
    unreviewedSenses: 0,
    modernMeanings: Array.isArray(wordObj?.modernMeanings) ? wordObj.modernMeanings.length : 0
  };

  const pushErr = (rule, reason) => errors.push({ file: relativeFile, bookId, id, word, rule, reason });
  const pushWarn = (rule, reason) => warnings.push({ file: relativeFile, bookId, id, word, rule, reason });

  const meanings = Array.isArray(wordObj?.meanings) ? wordObj.meanings : [];
  for (const m of meanings) {
    const ms = String(m || '');
    if (MID_WORD_GLUED_RU_RE.test(ms)) {
      pushErr('wenyan_garbled_text', `释义存在疑似腰斩/粘连切词「${ms}」`);
    } else if (/（如：/.test(ms)) {
      pushErr('wenyan_garbled_text', `释义残留自动切词标记「（如：」：${ms}`);
    }
    if (!hasBalancedParens(ms)) {
      pushErr('wenyan_garbled_text', `释义括号不匹配：${ms}`);
    }
  }

  const modernSet = new Set(
    Array.isArray(wordObj?.modernMeanings)
      ? wordObj.modernMeanings.map((m) => String(m || '').trim()).filter(Boolean)
      : []
  );

  const senseExamples = Array.isArray(wordObj?.senseExamples) ? wordObj.senseExamples : [];
  const seenNormalizedExamples = new Map();

  for (let idx = 0; idx < senseExamples.length; idx += 1) {
    const se = senseExamples[idx];
    if (!se || typeof se !== 'object') continue;
    const meaning = String(se.meaning || '').trim();
    const example = String(se.example || '').trim();
    const translation = String(se.translation || '').trim();
    const source = String(se.source || '').trim();
    const sourceTitle = String(se.sourceTitle || '').trim();
    const originSource = String(se.originSource || '').trim();
    const status = se.reviewStatus || 'unreviewed';

    if (status === 'human_verified') {
      stats.humanVerifiedSenses += 1;
      stats.reviewedSenses += 1;
    } else if (status === 'machine_reviewed') {
      stats.reviewedSenses += 1;
    } else {
      stats.unreviewedSenses += 1;
    }

    const reviewed = isReviewedWenyanSense(se);
    const hasModernCue = MODERN_CHINESE_CUE_PATTERNS.some((re) => re.test(meaning));

    if (reviewed) {
      if (!meaning) pushErr('wenyan_incomplete_sense', `第 ${idx + 1} 个已审义项缺少释义`);
      if (!example) pushErr('wenyan_incomplete_sense', `义项「${meaning}」已标记 ${status} 但缺少例句`);
      if (!translation) pushErr('wenyan_incomplete_sense', `义项「${meaning}」已标记 ${status} 但缺少今译`);
      if (!sourceTitle && !source) {
        pushErr('wenyan_incomplete_sense', `义项「${meaning}」已标记 ${status} 但缺少篇名/出处`);
      }
      if (!originSource) {
        pushErr('wenyan_incomplete_sense', `义项「${meaning}」已标记 ${status} 但缺少来源依据（originSource）`);
      }
      if (/待人工核对/.test(source) || /待人工核对/.test(example)) {
        pushErr('wenyan_incomplete_sense', `义项「${meaning}」已标记 ${status} 但仍含“待人工核对”`);
      }
      if (SHUOWEN_RE.test(sourceTitle) || SHUOWEN_RE.test(source) || SHUOWEN_RE.test(example)) {
        pushErr('wenyan_shuowen_example', `义项「${meaning}」不可将《说文》字书释义作为语境例句：${example}`);
      }
      if (hasModernCue) {
        pushErr('wenyan_modern_sense_mixed', `已审义项「${meaning}」疑似混入现代汉语用法`);
      }
    } else if (hasModernCue && !modernSet.has(meaning)) {
      pushWarn('wenyan_modern_sense_unseparated', `未审义项「${meaning}」疑似现代汉语用法，建议移至 modernMeanings`);
    }

    if (example) {
      if (!exampleContainsWenyanChar(word, meaning, example)) {
        if (reviewed) {
          pushErr(
            'wenyan_missing_target_in_sense',
            `已审义项「${meaning}」例句未包含目标字「${word}」：${example}`
          );
        }
      }

      const normEx = normalizeQuote(example);
      if (normEx) {
        if (seenNormalizedExamples.has(normEx)) {
          const prevMeaning = seenNormalizedExamples.get(normEx);
          pushErr(
            'wenyan_duplicate_sense_example',
            `义项「${prevMeaning}」与「${meaning}」复用了同一条例句：${example}`
          );
        } else {
          seenNormalizedExamples.set(normEx, meaning);
        }
      }
    }
  }

  return { errors, warnings, stats };
}

/**
 * 校验 curated.json（120 词）、zhongkao_wenyan.json（80 词）和 wenyan.json Unit 1–6
 * 同 ID 词条的义项与审核状态严格一致。
 */
export function inspectWenyanCrossBookConsistency(curatedData, zhongkaoData, wenyanData) {
  const errors = [];
  const curWords = Array.isArray(curatedData?.words) ? curatedData.words : [];
  const zkWords = Array.isArray(zhongkaoData?.words) ? zhongkaoData.words : [];
  const wyWords = Array.isArray(wenyanData?.words) ? wenyanData.words : [];

  const curMap = new Map(curWords.map((w) => [w.id, w]));

  for (const zk of zkWords) {
    const c = curMap.get(zk.id);
    if (!c) {
      errors.push({
        file: 'data/books/zhongkao_wenyan.json',
        bookId: 'zhongkao_wenyan',
        id: zk.id,
        word: zk.word,
        rule: 'wenyan_cross_book_mismatch',
        reason: `中考文言词条 ${zk.id} 未在 curated.json 中找到对应核心词`
      });
      continue;
    }
    if (JSON.stringify(zk.senseExamples || []) !== JSON.stringify(c.senseExamples || [])) {
      errors.push({
        file: 'data/books/zhongkao_wenyan.json',
        bookId: 'zhongkao_wenyan',
        id: zk.id,
        word: zk.word,
        rule: 'wenyan_cross_book_mismatch',
        reason: `中考文言词条 ${zk.id} 的 senseExamples 与 curated.json 不一致`
      });
    }
  }

  for (const wy of wyWords) {
    if (Number(wy.unit) > 6) continue;
    const c = curMap.get(wy.id);
    if (!c) {
      errors.push({
        file: 'data/books/wenyan.json',
        bookId: 'wenyan',
        id: wy.id,
        word: wy.word,
        rule: 'wenyan_cross_book_mismatch',
        reason: `wenyan.json 核心单元词条 ${wy.id} 未在 curated.json 中找到对应词条`
      });
      continue;
    }
    if (JSON.stringify(wy.senseExamples || []) !== JSON.stringify(c.senseExamples || [])) {
      errors.push({
        file: 'data/books/wenyan.json',
        bookId: 'wenyan',
        id: wy.id,
        word: wy.word,
        rule: 'wenyan_cross_book_mismatch',
        reason: `wenyan.json 核心单元词条 ${wy.id} 的 senseExamples 与 curated.json 不一致`
      });
    }
  }

  return errors;
}
