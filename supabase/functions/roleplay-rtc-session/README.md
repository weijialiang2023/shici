# `roleplay-rtc-session` — 阿里云百炼 WebRTC SDP 无状态握手函数

用于将浏览器发出的 WebRTC `Offer SDP` 转发给阿里云百炼北京实时语音节点（`qwen3-omni-flash-realtime`），换取 `Answer SDP` 返回浏览器。

建连完成后，语音媒体流与 DataChannel 字幕直接在 **用户浏览器 ↔ 阿里云北京节点** 间通过 UDP 传输，完全不受 Supabase Edge Function 150 秒长连接限制。

## 部署命令

```bash
# 1. 可选：配置平台托管模式密钥（不配置则仅支持用户自带百炼 Key 的无状态 BYOK 透传）
supabase secrets set \
  DASHSCOPE_API_KEY="sk-your-dashscope-key" \
  DASHSCOPE_WORKSPACE_ID="llm-your-workspace-id" \
  DASHSCOPE_REGION="cn-beijing" \
  ALLOWED_ORIGINS="https://weijialiang2023.github.io,http://localhost:5173"

# 2. 部署函数（使用 --no-verify-jwt 以同时兼容 BYOK 透传与函数内精确校验 Supabase JWT）
supabase functions deploy roleplay-rtc-session --no-verify-jwt
```

## 托管模式配额与全局预算告警环境变量

托管模式依赖 `supabase/schema.sql` 中的 `public.consume_voice_session_quota` 原子 RPC（基于 `pg_advisory_xact_lock`）：

- `SUPABASE_SERVICE_ROLE_KEY`：托管模式必填（缺失则返回 HTTP 503，绝不放行）
- `MAX_DAILY_SESSIONS_PER_USER`：单用户每日托管通话上限（默认 `10`）
- `MAX_GLOBAL_DAILY_SESSIONS`：全站每日托管通话上限（默认 `200`）
- `ESTIMATED_SESSION_COST_CENTS`：单次预估成本（分，默认 `15`）
- `MAX_GLOBAL_DAILY_BUDGET_CENTS`：全站每日预算熔断上限（分，默认 `2000`，即 ¥20.00）
- `BUDGET_ALERT_WEBHOOK_URL`：可选，达 80% 预警或 100% 熔断时异步 POST JSON 告警（已写入 `public.voice_budget_alerts` 去重表）

## 前端自动对接

只要前端 `.env` 或 GitHub Actions Secrets 配置了 `VITE_SUPABASE_URL`，前端会自动推导中转地址为：

```text
https://<your-project>.supabase.co/functions/v1/roleplay-rtc-session
```

也可在「配置口语 AI 接口 → 高级设置」中填写自定义 `WebRTC 中转地址`。
