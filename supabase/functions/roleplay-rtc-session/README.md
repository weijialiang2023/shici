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

## 前端自动对接

只要前端 `.env` 或 GitHub Actions Secrets 配置了 `VITE_SUPABASE_URL`，前端会自动推导中转地址为：

```text
https://<your-project>.supabase.co/functions/v1/roleplay-rtc-session
```

也可在「配置口语 AI 接口 → 高级设置」中填写自定义 `WebRTC 中转地址`。
