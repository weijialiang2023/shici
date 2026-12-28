#!/usr/bin/env node
/**
 * 拾词外部依赖连通性与延迟探测脚本（无第三方依赖，不打印任何密钥）。
 * 用法：npm run probe:access
 */
import fs from 'node:fs';
import path from 'node:path';

const TIMEOUT_MS = 6000;

function readEnvValue(key) {
  if (process.env[key]) return process.env[key].trim();
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return '';
  try {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const k = trimmed.slice(0, eq).trim();
      if (k !== key) continue;
      return trimmed
        .slice(eq + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
    }
  } catch {
    return '';
  }
  return '';
}

function maskHost(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return `${u.protocol}//${u.host}${u.pathname}`;
  } catch {
    return rawUrl;
  }
}

async function probeTarget(target) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const start = Date.now();
  try {
    const res = await fetch(target.url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: target.accept || '*/*',
        'User-Agent': 'shici-access-probe/1.0'
      }
    });
    const latencyMs = Date.now() - start;
    // Consume a tiny slice so socket closes cleanly
    await res.text().catch(() => '');
    return {
      name: target.name,
      category: target.category,
      endpoint: maskHost(target.url),
      ok: res.status >= 200 && res.status < 500,
      status: res.status,
      latencyMs,
      error: null
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const isTimeout = err?.name === 'AbortError';
    return {
      name: target.name,
      category: target.category,
      endpoint: maskHost(target.url),
      ok: false,
      status: null,
      latencyMs,
      error: isTimeout ? `超时 (>${TIMEOUT_MS}ms)` : err?.cause?.code || err?.message || '连接失败'
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const supabaseUrl = readEnvValue('VITE_SUPABASE_URL').replace(/\/+$/, '');
  const targets = [
    {
      name: 'GitHub Pages 首页',
      category: '静态托管',
      url: 'https://weijialiang2023.github.io/shici/',
      accept: 'text/html'
    },
    {
      name: 'GitHub Pages 词库索引',
      category: '词库分片',
      url: 'https://weijialiang2023.github.io/shici/data/manifest.json',
      accept: 'application/json'
    },
    {
      name: 'Supabase 鉴权健康接口',
      category: '云同步与登录',
      url: supabaseUrl
        ? `${supabaseUrl}/auth/v1/health`
        : 'https://api.supabase.com/',
      accept: 'application/json'
    },
    {
      name: 'Wikipedia REST 配图',
      category: '英语配图',
      url: 'https://en.wikipedia.org/api/rest_v1/page/summary/apple',
      accept: 'application/json'
    },
    {
      name: '阿里云百炼 DashScope',
      category: '国内实时语音',
      url: 'https://dashscope.aliyuncs.com/',
      accept: '*/*'
    }
  ];

  console.log(`\n[probe:access] 探测时间：${new Date().toISOString()}（超时阈值 ${TIMEOUT_MS}ms）\n`);
  if (!supabaseUrl) {
    console.log('[probe:access] 提示：未检测到 VITE_SUPABASE_URL，云同步项改测通用域名 api.supabase.com。\n');
  }

  const results = [];
  for (const t of targets) {
    const r = await probeTarget(t);
    results.push(r);
    const statusText = r.status !== null ? `HTTP ${r.status}` : 'ERR';
    const note = r.error ? ` (${r.error})` : '';
    console.log(
      `${r.ok ? '✅' : '❌'} [${r.category}] ${r.name} | ${statusText} | ${r.latencyMs}ms | ${r.endpoint}${note}`
    );
  }

  console.log('\n--- JSON ---');
  console.log(JSON.stringify({ measuredAt: new Date().toISOString(), timeoutMs: TIMEOUT_MS, results }, null, 2));
}

main().catch((err) => {
  console.error('[probe:access] 执行失败：', err?.message || err);
  process.exit(1);
});
