#!/usr/bin/env node
/**
 * 拾词 Pro 会员激活码批量生成脚本（零第三方依赖，密码学安全随机）
 *
 * 用法示例：
 *   node scripts/generate-redeem-codes.mjs --plan pro_monthly --count 10 --note "小红书首批"
 *   node scripts/generate-redeem-codes.mjs --plan pro_semester --count 20 --note "高一试点"
 *   node scripts/generate-redeem-codes.mjs --plan pro_yearly --count 5 --note "年卡"
 */
import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 排除易混淆字符 0/O/1/I
const PLAN_META = {
  pro_monthly: { tier: 'pro', days: 30, label: 'Pro 月卡（30天）' },
  pro_semester: { tier: 'pro', days: 180, label: 'Pro 学期卡（180天）' },
  pro_yearly: { tier: 'pro', days: 365, label: 'Pro 年卡（365天）' },
  school_class: { tier: 'school_class', days: 180, label: '班级版（180天）' }
};

function parseArg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

function randomChunk(len = 4) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

function main() {
  const planId = parseArg('plan', 'pro_semester');
  const meta = PLAN_META[planId];
  if (!meta) {
    console.error(`不支持的套餐：${planId}。可选：${Object.keys(PLAN_META).join(', ')}`);
    process.exit(1);
  }
  const count = Math.max(1, Math.min(200, Number(parseArg('count', '10')) || 10));
  const maxUses = Math.max(1, Math.min(1000, Number(parseArg('max-uses', '1')) || 1));
  const note = String(parseArg('note', '商业化激活码')).replace(/'/g, "''");

  const codes = new Set();
  while (codes.size < count) {
    codes.add(`SHICI-${randomChunk(4)}-${randomChunk(4)}`);
  }
  const list = Array.from(codes);

  console.log(`\n=== 拾词激活码生成结果：${meta.label} × ${count}（每码可用 ${maxUses} 次）===\n`);
  console.log('--- 发给用户的激活码清单（可直接粘贴到面包多 / 爱发电 / 微信发货）---');
  for (const c of list) console.log(c);

  console.log('\n--- 粘贴到 Supabase SQL Editor 执行即可入库生效 ---');
  const values = list
    .map(
      (c) => `  ('${c}', '${planId}', '${meta.tier}', ${meta.days}, ${maxUses}, '${note}')`
    )
    .join(',\n');
  console.log(
    `insert into public.redemption_codes (code, plan_id, tier, duration_days, max_uses, note)\nvalues\n${values}\non conflict (code) do nothing;\n`
  );
}

main();
