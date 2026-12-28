#!/usr/bin/env node
/**
 * 拾词词库质检脚本（支持 CI 门禁）
 *
 * 检查 data/books/*.json（跳过旧版聚合索引 index.json）：
 *  - 缺字段、重复词条、例句不含目标词（含英语词形变化）、译文为空、拼音/音标格式异常、抓取污染
 *  - 严格分为「确定错误」和「待人工核对」两类输出，每条附文件、词条 id 与理由
 *  - 仅在存在「确定错误」时返回退出码 1；仅含「待人工核对」时返回 0
 *
 * 用法：
 *   node scripts/qc-vocab.mjs                  # 扫描全部词书并写入 data/vocab-qc-report.md
 *   node scripts/qc-vocab.mjs --json           # 输出 JSON 报告到 stdout
 *   node scripts/qc-vocab.mjs --no-write       # 不写文件，仅打印摘要与明细
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGLISH_BOOKS, WENYAN_BOOKS, inspectBookData } from './lib/vocab-qc-core.mjs';
import { inspectWenyanCrossBookConsistency } from './lib/wenyan-validator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data', 'books');
const REPORT_PATH = path.join(ROOT, 'data', 'vocab-qc-report.md');

const args = new Set(process.argv.slice(2));
const jsonMode = args.has('--json');
const noWrite = args.has('--no-write');

const RULE_LABELS = {
  missing_required_field: '缺必填字段',
  duplicate_entry: '重复词条',
  missing_target_in_example: '例句缺少目标词',
  empty_translation: '译文为空',
  malformed_phonetics: '音标/拼音格式异常',
  corrupted_content: '内容抓取污染',
  missing_extension_example: '拓展库缺例句',
  empty_extension_translation: '拓展库译文为空',
  wenyan_variant_or_missing_target: '文言例句未见简体目标字',
  template_example: '疑似模板例句',
  fragment_example: '疑似短语/残缺例句',
  pending_sense_citation: '文言义项缺课内定本例句或出处',
  wenyan_garbled_text: '文言释义文本粘连/腰斩残片',
  wenyan_incomplete_sense: '文言已审义项缺必填字段',
  wenyan_shuowen_example: '文言误用《说文》作语境例句',
  wenyan_modern_sense_mixed: '文言已审义项混入现代汉语用法',
  wenyan_modern_sense_unseparated: '文言未审义项疑似现代汉语用法',
  wenyan_missing_target_in_sense: '文言已审义项例句缺目标字',
  wenyan_duplicate_sense_example: '文言同字不同义项复用同一例句',
  wenyan_cross_book_mismatch: '文言跨词书同 ID 数据不一致'
};

function renderMarkdownReport(bookResults, allErrors, allWarnings) {
  const lines = [
    '# 拾词词库质检报告（data/books）',
    '',
    `- 扫描词书数：${bookResults.length}`,
    `- 扫描总词条：${bookResults.reduce((s, r) => s + r.totalWords, 0)}`,
    `- **确定错误（导致 CI 失败）**：**${allErrors.length}** 条`,
    `- **待人工核对（不阻断 CI）**：**${allWarnings.length}** 条`,
    '',
    '> 原则：严禁编造例句与古文出处；「确定错误」需查证权威来源修正后方可合并，「待人工核对」需人工按教材/词典核定。',
    '',
    '## 一、各词书质检汇总',
    '',
    '| 文件 | 词书 | 总词数 | 确定错误 | 待人工核对 |',
    '|---|---|---:|---:|---:|'
  ];

  for (const r of bookResults) {
    lines.push(`| \`${r.file}\` | ${r.bookId} | ${r.totalWords} | ${r.errors.length} | ${r.warnings.length} |`);
  }

  lines.push('', '## 二、确定错误（需修复，触发 CI 失败）', '');
  if (allErrors.length === 0) {
    lines.push('无确定错误。');
  } else {
    lines.push('| 文件 | 词条 ID | 词头 | 类别 | 理由 |');
    lines.push('|---|---|---|---|---|');
    for (const item of allErrors) {
      const safeReason = item.reason.replace(/\|/g, '\\|').replace(/\n/g, ' ');
      lines.push(
        `| \`${item.file}\` | \`${item.id}\` | ${item.word} | ${RULE_LABELS[item.rule] || item.rule} | ${safeReason} |`
      );
    }
  }

  lines.push('', '## 三、待人工核对（仅提示，不触发 CI 失败）', '');
  if (allWarnings.length === 0) {
    lines.push('无待人工核对项。');
  } else {
    // Group summary counts by rule first
    const byRule = new Map();
    for (const w of allWarnings) {
      byRule.set(w.rule, (byRule.get(w.rule) || 0) + 1);
    }
    lines.push('### 分类计数', '');
    for (const [rule, count] of byRule.entries()) {
      lines.push(`- **${RULE_LABELS[rule] || rule}**（\`${rule}\`）：${count} 条`);
    }

    // List high-priority review items in full (missing Wenyan target, missing extension examples, pending curated citations, templates)
    const highPriorityRules = new Set([
      'missing_extension_example',
      'wenyan_variant_or_missing_target',
      'pending_sense_citation',
      'template_example'
    ]);
    const highPriority = allWarnings.filter((w) => highPriorityRules.has(w.rule));
    const bulkWarnings = allWarnings.filter((w) => !highPriorityRules.has(w.rule));

    if (highPriority.length > 0) {
      lines.push('', `### 重点待核对清单（共 ${highPriority.length} 条，展示前 200 条）`, '');
      lines.push('| 文件 | 词条 ID | 词头 | 类别 | 理由 |');
      lines.push('|---|---|---|---|---|');
      for (const item of highPriority.slice(0, 200)) {
        const safeReason = item.reason.replace(/\|/g, '\\|').replace(/\n/g, ' ');
        lines.push(
          `| \`${item.file}\` | \`${item.id}\` | ${item.word} | ${RULE_LABELS[item.rule] || item.rule} | ${safeReason} |`
        );
      }
    }

    if (bulkWarnings.length > 0) {
      lines.push('', `### 批量待补全/短语抽样（共 ${bulkWarnings.length} 条，展示前 80 条）`, '');
      lines.push('| 文件 | 词条 ID | 词头 | 类别 | 理由 |');
      lines.push('|---|---|---|---|---|');
      for (const item of bulkWarnings.slice(0, 80)) {
        const safeReason = item.reason.replace(/\|/g, '\\|').replace(/\n/g, ' ');
        lines.push(
          `| \`${item.file}\` | \`${item.id}\` | ${item.word} | ${RULE_LABELS[item.rule] || item.rule} | ${safeReason} |`
        );
      }
    }
  }

  return `${lines.join('\n')}\n`;
}

function main() {
  const files = fs
    .readdirSync(BOOKS_DIR)
    .filter((f) => f.endsWith('.json') && f !== 'index.json')
    .sort();

  const bookResults = [];
  const allErrors = [];
  const allWarnings = [];
  const parsedWenyanBooks = {};
  const wenyanSummary = {
    coreHumanVerifiedSenses: 0,
    coreMachineReviewedSenses: 0,
    coreUnreviewedSenses: 0,
    extendedUnreviewedSenses: 0,
    modernSeparatedSenses: 0
  };

  for (const file of files) {
    const bookId = file.replace(/\.json$/, '');
    if (!ENGLISH_BOOKS.has(bookId) && !WENYAN_BOOKS.has(bookId)) {
      continue;
    }
    const absPath = path.join(BOOKS_DIR, file);
    const relPath = path.relative(ROOT, absPath);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(absPath, 'utf8'));
    } catch (err) {
      const res = {
        bookId,
        file: relPath,
        totalWords: 0,
        errors: [
          {
            file: relPath,
            bookId,
            id: '(file)',
            word: '(json)',
            rule: 'corrupted_content',
            reason: `JSON 解析失败：${err instanceof Error ? err.message : String(err)}`
          }
        ],
        warnings: []
      };
      bookResults.push(res);
      allErrors.push(...res.errors);
      continue;
    }

    const res = inspectBookData(bookId, relPath, parsed);
    bookResults.push(res);
    allErrors.push(...res.errors);
    allWarnings.push(...res.warnings);

    if (WENYAN_BOOKS.has(bookId)) {
      parsedWenyanBooks[bookId] = parsed;
      if (bookId === 'curated') {
        for (const w of parsed.words || []) {
          for (const se of w.senseExamples || []) {
            if (se.reviewStatus === 'human_verified') wenyanSummary.coreHumanVerifiedSenses += 1;
            else if (se.reviewStatus === 'machine_reviewed') wenyanSummary.coreMachineReviewedSenses += 1;
            else wenyanSummary.coreUnreviewedSenses += 1;
          }
        }
      } else if (bookId === 'wenyan') {
        for (const w of parsed.words || []) {
          if (Array.isArray(w.modernMeanings)) {
            wenyanSummary.modernSeparatedSenses += w.modernMeanings.length;
          }
          if (Number(w.unit) > 6) {
            for (const se of w.senseExamples || []) {
              if (!se.reviewStatus || se.reviewStatus === 'unreviewed') {
                wenyanSummary.extendedUnreviewedSenses += 1;
              }
            }
          }
        }
      }
    }
  }

  // Cross-book consistency check for curated / zhongkao_wenyan / wenyan Units 1–6
  if (parsedWenyanBooks.curated && parsedWenyanBooks.zhongkao_wenyan && parsedWenyanBooks.wenyan) {
    const crossErrors = inspectWenyanCrossBookConsistency(
      parsedWenyanBooks.curated,
      parsedWenyanBooks.zhongkao_wenyan,
      parsedWenyanBooks.wenyan
    );
    allErrors.push(...crossErrors);
  }

  if (!noWrite) {
    const md = renderMarkdownReport(bookResults, allErrors, allWarnings);
    fs.writeFileSync(REPORT_PATH, md, 'utf8');
  }

  if (jsonMode) {
    console.log(
      JSON.stringify(
        {
          totalBooks: bookResults.length,
          totalWords: bookResults.reduce((s, r) => s + r.totalWords, 0),
          errorCount: allErrors.length,
          warningCount: allWarnings.length,
          errors: allErrors,
          warnings: allWarnings
        },
        null,
        2
      )
    );
  } else {
    console.log(
      `[vocab-qc] 扫描完成：${bookResults.length} 本词书，共 ${bookResults.reduce((s, r) => s + r.totalWords, 0)} 词 | 确定错误: ${allErrors.length} | 待人工核对: ${allWarnings.length}`
    );
    console.log(
      `[vocab-qc] 文言状态：核心120已审定(human)=${wenyanSummary.coreHumanVerifiedSenses}，机审(machine)=${wenyanSummary.coreMachineReviewedSenses}，待审(unreviewed)=${wenyanSummary.coreUnreviewedSenses} | 拓展待审义项=${wenyanSummary.extendedUnreviewedSenses} | 已分离现代义=${wenyanSummary.modernSeparatedSenses}`
    );
    if (!noWrite) {
      console.log(`[vocab-qc] 详细报告已写入：${path.relative(ROOT, REPORT_PATH)}`);
    }
    if (allErrors.length > 0) {
      console.error('\n[vocab-qc] 确定错误明细（触发非零退出）：');
      for (const e of allErrors) {
        console.error(`  - [${e.file}] id=${e.id} (${e.word}) | ${e.rule}: ${e.reason}`);
      }
    }
  }

  // Strictly fail ONLY on definite errors; warnings never fail CI
  process.exit(allErrors.length > 0 ? 1 : 0);
}

main();
