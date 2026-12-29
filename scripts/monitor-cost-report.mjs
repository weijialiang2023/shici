#!/usr/bin/env node
/**
 * 拾词成本、收益与重度用户监控脚本（只读，绝不硬编码密钥）
 *
 * 使用方式：
 *   SUPABASE_SERVICE_ROLE_KEY=你的密钥 node scripts/monitor-cost-report.mjs
 *   SUPABASE_SERVICE_ROLE_KEY=你的密钥 node scripts/monitor-cost-report.mjs --fail-on-alert
 */
import fs from 'node:fs';
import path from 'node:path';

const PLAN_PRICES_YUAN = {
  pro_monthly: 19,
  pro_semester: 69,
  pro_yearly: 119,
  school_class: 300
};

const TEXT_COST_PER_TURN_YUAN = 0.007;
const VOICE_COST_PER_TURN_YUAN = 0.04;
const VOICE_SESSION_COST_YUAN = 0.15;
const HEAVY_USER_THRESHOLD = 35;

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

const failOnAlert = process.argv.includes('--fail-on-alert');
const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || readEnvFileUrl()).replace(/\/+$/, '');
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (!supabaseUrl || !serviceKey) {
  console.error('缺少环境变量：请设置 SUPABASE_URL（或在 .env 中配置 VITE_SUPABASE_URL）与 SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const headers = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`
};

async function fetchTable(table, query = 'select=*') {
  const res = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, { headers });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`读取 ${table} 失败（HTTP ${res.status}）: ${txt.slice(0, 120)}`);
  }
  return await res.json();
}

function isoDateDaysAgo(days) {
  const d = new Date(Date.now() - days * 86400_000);
  return d.toISOString().slice(0, 10);
}

function fmtYuan(n) {
  return `¥${n.toFixed(2)}`;
}

async function main() {
  const today = isoDateDaysAgo(0);
  const d7 = isoDateDaysAgo(6);
  const d30 = isoDateDaysAgo(29);

  const [chatRows, voiceRows, chatAlerts, voiceAlerts, subs, codes, history] = await Promise.all([
    fetchTable('roleplay_chat_quota_daily', `select=*&day=gte.${d30}&order=day.desc`),
    fetchTable('voice_quota_daily', `select=*&day=gte.${d30}&order=day.desc`),
    fetchTable('roleplay_usage_alerts', `select=*&day=gte.${d30}&order=created_at.desc&limit=30`),
    fetchTable('voice_budget_alerts', `select=*&day=gte.${d30}&order=created_at.desc&limit=20`),
    fetchTable('user_subscriptions', 'select=*'),
    fetchTable('redemption_codes', 'select=*'),
    fetchTable('redemption_history', 'select=*')
  ]);

  const globalChat = chatRows.filter((r) => r.scope_key === 'global');
  const sumTurns = (since) =>
    globalChat.filter((r) => r.day >= since).reduce((acc, r) => acc + Number(r.turn_count || 0), 0);

  const turnsToday = sumTurns(today);
  const turns7d = sumTurns(d7);
  const turns30d = sumTurns(d30);

  const globalVoice = voiceRows.filter((r) => r.scope_key === 'global');
  const sumVoice = (since) =>
    globalVoice.filter((r) => r.day >= since).reduce((acc, r) => acc + Number(r.session_count || 0), 0);
  const voiceToday = sumVoice(today);
  const voice7d = sumVoice(d7);
  const voice30d = sumVoice(d30);

  const activePro = subs.filter(
    (s) =>
      (s.tier === 'pro' || s.tier === 'school_class') &&
      s.status === 'active' &&
      (!s.expires_at || Date.parse(s.expires_at) > Date.now())
  );

  const grossRevenue = history.reduce(
    (acc, h) => acc + (PLAN_PRICES_YUAN[h.plan_id] || 0),
    0
  );
  const unusedCodes = codes.filter((c) => Number(c.used_count || 0) < Number(c.max_uses || 1));

  const heavyUsers = chatRows
    .filter((r) => r.scope_key !== 'global' && Number(r.turn_count || 0) >= HEAVY_USER_THRESHOLD)
    .sort((a, b) => Number(b.turn_count) - Number(a.turn_count));

  console.log(`\n=== 拾词成本与收益监控报告（${today} UTC）===`);
  console.log(`\n[1] 口语用量与 AI 成本区间`);
  console.log(
    `  今日：对话 ${turnsToday} 轮 | 实时语音 ${voiceToday} 次 | 预估成本 ${fmtYuan(turnsToday * TEXT_COST_PER_TURN_YUAN + voiceToday * VOICE_SESSION_COST_YUAN)} ~ ${fmtYuan(turnsToday * VOICE_COST_PER_TURN_YUAN + voiceToday * VOICE_SESSION_COST_YUAN)}`
  );
  console.log(
    `  近7天：对话 ${turns7d} 轮 | 实时语音 ${voice7d} 次 | 预估成本 ${fmtYuan(turns7d * TEXT_COST_PER_TURN_YUAN + voice7d * VOICE_SESSION_COST_YUAN)} ~ ${fmtYuan(turns7d * VOICE_COST_PER_TURN_YUAN + voice7d * VOICE_SESSION_COST_YUAN)}`
  );
  console.log(
    `  近30天：对话 ${turns30d} 轮 | 实时语音 ${voice30d} 次 | 预估成本 ${fmtYuan(turns30d * TEXT_COST_PER_TURN_YUAN + voice30d * VOICE_SESSION_COST_YUAN)} ~ ${fmtYuan(turns30d * VOICE_COST_PER_TURN_YUAN + voice30d * VOICE_SESSION_COST_YUAN)}`
  );

  console.log(`\n[2] 会员与收益概况`);
  console.log(`  当前有效 Pro 会员：${activePro.length} 人`);
  console.log(`  已兑换激活码：${history.length} 个 | 未兑换库存：${unusedCodes.length} 个`);
  console.log(`  按标价估算累计毛营收：${fmtYuan(grossRevenue)}`);

  console.log(`\n[3] 重度用户监控（单日 >= ${HEAVY_USER_THRESHOLD} 轮）`);
  if (heavyUsers.length === 0) {
    console.log('  无异常重度用户。');
  } else {
    for (const u of heavyUsers.slice(0, 15)) {
      console.log(`  - ${u.day} | ${u.scope_key} | ${u.turn_count} 轮`);
    }
  }

  const allAlerts = [
    ...chatAlerts.map((a) => ({ day: a.day, level: a.alert_level, msg: a.message, key: a.scope_key })),
    ...voiceAlerts.map((a) => ({ day: a.day, level: a.alert_level, msg: a.message, key: a.scope_key }))
  ];
  console.log(`\n[4] 近期告警记录（共 ${allAlerts.length} 条）`);
  if (allAlerts.length === 0) {
    console.log('  暂无成本或重度用户告警。');
  } else {
    for (const a of allAlerts.slice(0, 15)) {
      console.log(`  - [${a.day}] (${a.level}) ${a.key}: ${a.msg}`);
    }
  }
  console.log('');

  const criticalToday = chatAlerts.filter(
    (a) => a.day === today && ['global_80', 'global_100', 'pro_cap_100'].includes(a.alert_level)
  );
  if (failOnAlert && criticalToday.length > 0) {
    console.error(`检测到今日有 ${criticalToday.length} 条高危成本告警！`);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
