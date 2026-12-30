#!/usr/bin/env node
/**
 * 批量生成拾词 Pro 激活码并写入 Supabase（可直接粘贴到面包多 / 爱发电自动发卡）
 *
 * 使用方式：
 *   SUPABASE_SERVICE_ROLE_KEY=你的密钥 node scripts/generate-codes.mjs --plan pro_monthly --count 20 --note "mianbaoduo-batch1"
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PLAN_CONFIG = {
  pro_monthly: { tier: 'pro', duration_days: 30 },
  pro_semester: { tier: 'pro', duration_days: 180 },
  pro_yearly: { tier: 'pro', duration_days: 365 },
  school_class: { tier: 'school_class', duration_days: 365 }
};

function readArg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function readEnvFileUrl() {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return '';
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(/^VITE_SUPABASE_URL=(.+)$/m);
    return match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
  } catch {
    return '';
  }
}

const planId = readArg('plan', 'pro_monthly');
const count = Math.min(200, Math.max(1, Number(readArg('count', '10')) || 10));
const note = String(readArg('note', `batch-${new Date().toISOString().slice(0, 10)}`)).slice(0, 120);

if (!PLAN_CONFIG[planId]) {
  console.error(`不支持的 plan: ${planId}，可选：${Object.keys(PLAN_CONFIG).join(', ')}`);
  process.exit(1);
}

const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || readEnvFileUrl()).replace(/\/+$/, '');
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
if (!supabaseUrl || !serviceKey) {
  console.error('缺少环境变量：请设置 SUPABASE_URL（或在 .env 中配置 VITE_SUPABASE_URL）与 SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomGroup(len = 4) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

const rows = [];
const seen = new Set();
while (rows.length < count) {
  const code = `SHICI-${randomGroup(4)}-${randomGroup(4)}`;
  if (seen.has(code)) continue;
  seen.add(code);
  rows.push({
    code,
    plan_id: planId,
    tier: PLAN_CONFIG[planId].tier,
    duration_days: PLAN_CONFIG[planId].duration_days,
    max_uses: 1,
    note
  });
}

const res = await fetch(`${supabaseUrl}/rest/v1/redemption_codes`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${serviceKey}`,
    apikey: serviceKey,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal'
  },
  body: JSON.stringify(rows)
});

if (!res.ok) {
  console.error(`写入失败 (HTTP ${res.status}): ${await res.text()}`);
  process.exit(1);
}

console.error(`成功生成并入库 ${rows.length} 个 ${planId} 激活码（备注：${note}）：`);
for (const r of rows) {
  console.log(r.code);
}
