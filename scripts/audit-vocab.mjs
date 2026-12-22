#!/usr/bin/env node
/**
 * 拾词词库质量审计脚本
 * 扫描 data/books/*.json，输出可疑条目与「待人工核对」清单到 data/audit-report.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data', 'books');
const REPORT_PATH = path.join(ROOT, 'data', 'audit-report.md');

function loadWords(name) {
  const raw = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, `${name}.json`), 'utf8'));
  return Array.isArray(raw) ? raw : raw.words || [];
}

function main() {
  const lines = [
    '# 拾词词库质量扫描报告',
    '',
    `扫描时间：${new Date().toISOString()}`,
    '',
    '> 原则：不编造例句与古典出处；下列未能自动补全或仍存疑问的条目统一标为 **待人工核对**。',
    ''
  ];

  // 1. English books scan
  const enBooks = ['gaokao', 'zhongkao', 'cambridge_pet', 'cambridge_ielts', 'cet4', 'cet6', 'ielts', 'toefl'];
  lines.push('## 一、英语词库扫描汇总', '');
  lines.push('| 词书 | 总词数 | 缺例句 | 缺译文 | 模板句 | 残缺/JSON | 标点空格 | 待人工核对短语碎片 |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|');

  const enReviewItems = [];
  for (const name of enBooks) {
    const words = loadWords(name);
    let noEx = 0;
    let noTr = 0;
    let tpl = 0;
    let badJson = 0;
    let spacePunct = 0;
    let frag = 0;

    for (const w of words) {
      const ex = String(w.example || '').trim();
      const tr = String(w.translation || '').trim();
      if (!ex) noEx += 1;
      if (!tr) noTr += 1;
      if (/In class, we practiced|Our teacher asked us to use/i.test(ex)) {
        tpl += 1;
        if (enReviewItems.length < 120) {
          enReviewItems.push(`- [${name}] \`${w.word}\`（待人工核对）：模板例句 \`${ex}\``);
        }
      }
      if (/COLLOINEXA|[\[\]{}]/.test(ex)) badJson += 1;
      if (/\s+[.,!?;:]$/.test(ex)) spacePunct += 1;
      if (ex && (/^\.\.\./.test(ex) || !/[.!?。]$/.test(ex) || ex.split(/\s+/).length < 4)) {
        frag += 1;
        if (name === 'gaokao' && enReviewItems.length < 120) {
          enReviewItems.push(`- [${name}] \`${w.word}\`（待人工核对）：例句为短语/非完整句 \`${ex}\``);
        }
      }
    }
    lines.push(`| ${name} | ${words.length} | ${noEx} | ${noTr} | ${tpl} | ${badJson} | ${spacePunct} | ${frag} |`);
  }

  // 2. Wenyan books scan
  lines.push('', '## 二、文言实词扫描汇总', '');
  lines.push('| 词书 | 总词数 | 缺主例句 | 缺主译文 | 义项数 | 已配例句与出处义项 | 待人工核对义项 |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|');

  const wyReviewItems = [];
  for (const name of ['curated', 'zhongkao_wenyan', 'wenyan']) {
    const words = loadWords(name);
    let noEx = 0;
    let noTr = 0;
    let totalSenses = 0;
    let verifiedSenses = 0;
    let pendingSenses = 0;

    for (const w of words) {
      const ex = String(w.example || '').trim();
      const tr = String(w.translation || '').trim();
      if (!ex) {
        noEx += 1;
        wyReviewItems.push(`- [${name}] \`${w.word}\`（待人工核对）：缺主例句`);
      }
      if (!tr) noTr += 1;

      const ms = Array.isArray(w.meanings) ? w.meanings : [];
      totalSenses += ms.length;
      if (Array.isArray(w.senseExamples)) {
        for (const se of w.senseExamples) {
          if (se.example && se.source && se.source !== '待人工核对') {
            verifiedSenses += 1;
          } else {
            pendingSenses += 1;
            if (name === 'curated' || wyReviewItems.length < 160) {
              wyReviewItems.push(
                `- [${name}] \`${w.word}\` 义项「${se.meaning}」（待人工核对）：尚缺课内定本例句或出处`
              );
            }
          }
        }
      } else {
        pendingSenses += ms.length;
      }
    }
    lines.push(`| ${name} | ${words.length} | ${noEx} | ${noTr} | ${totalSenses} | ${verifiedSenses} | ${pendingSenses} |`);
  }

  lines.push('', '## 三、待人工核对清单（节选）', '');
  if (wyReviewItems.length) {
    lines.push('### 文言实词待人工核对', ...wyReviewItems.slice(0, 80), '');
  }
  if (enReviewItems.length) {
    lines.push('### 英语词库待人工核对（短语例句 / 扩展库模板句）', ...enReviewItems.slice(0, 80), '');
  }

  fs.writeFileSync(REPORT_PATH, `${lines.join('\n')}\n`);
  console.log(`Audit report written -> ${path.relative(ROOT, REPORT_PATH)}`);
}

main();
