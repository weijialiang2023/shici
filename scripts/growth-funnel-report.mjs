#!/usr/bin/env node
/**
 * 拾词增长漏斗、留存与词条纠错日报（只读，绝不硬编码密钥）
 *
 * 使用方式：
 *   SUPABASE_SERVICE_ROLE_KEY=你的密钥 node scripts/growth-funnel-report.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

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

const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || readEnvFileUrl()).replace(/\/+$/, '');
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (!supabaseUrl || !serviceKey) {
  console.error('缺少环境变量：请设置 SUPABASE_URL（或在 .env 中配置 VITE_SUPABASE_URL）与 SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${serviceKey}`,
  apikey: serviceKey,
  'Content-Type': 'application/json'
};

async function fetchRows(queryPath) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${queryPath}`, { headers });
  if (!res.ok) {
    throw new Error(`查询失败 ${queryPath} (HTTP ${res.status}): ${await res.text()}`);
  }
  return res.json();
}

const sevenDaysAgo = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);

const [events, feedback, subs, redemptions] = await Promise.all([
  fetchRows(`product_events?day=gte.${sevenDaysAgo}&select=day,session_id,event_name,platform&limit=10000`),
  fetchRows('word_feedback?status=eq.open&order=created_at.desc&select=id,word_text,book_id,subject,category,note,contact,created_at&limit=50'),
  fetchRows('user_subscriptions?select=tier,plan_id,status,source,expires_at'),
  fetchRows('redemption_history?order=redeemed_at.desc&select=plan_id,redeemed_at&limit=100')
]);

const counts = {};
const sessionsByDay = new Map();
const daysBySession = new Map();

for (const ev of events) {
  counts[ev.event_name] = (counts[ev.event_name] || 0) + 1;
  if (!sessionsByDay.has(ev.day)) sessionsByDay.set(ev.day, new Set());
  sessionsByDay.get(ev.day).add(ev.session_id);
  if (!daysBySession.has(ev.session_id)) daysBySession.set(ev.session_id, new Set());
  daysBySession.get(ev.session_id).add(ev.day);
}

let multiDaySessions = 0;
for (const ds of daysBySession.values()) {
  if (ds.size >= 2) multiDaySessions += 1;
}
const totalSessions = daysBySession.size;
const returnRate = totalSessions > 0 ? ((multiDaySessions / totalSessions) * 100).toFixed(1) : '0.0';
const activePros = subs.filter((s) => s.status === 'active' && (s.tier === 'pro' || s.tier === 'school_class'));

console.log('=== 拾词近 7 天经营与增长日报 ===');
console.log(`统计起点：${sevenDaysAgo} | 总独立会话：${totalSessions} | 跨天回访：${multiDaySessions} (${returnRate}%)`);
console.log('\n[每日活跃会话]');
for (const day of Array.from(sessionsByDay.keys()).sort()) {
  console.log(`  ${day}: ${sessionsByDay.get(day).size} 人`);
}
console.log('\n[转化漏斗]');
console.log(`  官网访问 (landing_visit):      ${counts.landing_visit || 0}`);
console.log(`  进入背词 (app_enter):          ${counts.app_enter || 0}`);
console.log(`  打开 Pro 弹窗 (pro_modal_open): ${counts.pro_modal_open || 0}`);
console.log(`  点击购买/订阅 (pro_checkout):  ${counts.pro_checkout_click || 0}`);
console.log(`  打开诊断卷 (report_modal_open): ${counts.report_modal_open || 0}`);
console.log(`  打印/导出 PDF (report_print):  ${counts.report_print || 0}`);
console.log('\n[付费与激活码]');
console.log(`  有效 Pro 订阅数：${activePros.length} | 累计激活码兑换记录：${redemptions.length}`);
console.log('\n[待处理词条纠错]');
if (feedback.length === 0) {
  console.log('  暂无未处理纠错。');
} else {
  for (const item of feedback) {
    console.log(`  #${item.id} [${item.subject}/${item.category}] ${item.word_text} (${item.book_id}) - ${item.note || '无备注'} ${item.contact ? `| 联系: ${item.contact}` : ''}`);
  }
}
