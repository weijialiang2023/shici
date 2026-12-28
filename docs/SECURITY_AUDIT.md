# 安全与成本审计报告（Stage 4 · SECURITY_AUDIT）

> 本文档记录「拾词」在 API Key 存储、云端同步、托管语音限额/预算、Supabase RLS 策略与依赖漏洞等方面的安全与成本治理现状。

---

## 一、依赖漏洞分诊（区分线上依赖 vs 开发依赖）

| 检查范围 | 命令 | 修复前 | 修复后（非破坏性 `npm audit fix`） | 影响面 |
| --- | --- | --- | --- | --- |
| **线上运行时依赖** | `npm audit --omit=dev` | **0 漏洞** | **0 漏洞** | 随网页/PWA/桌面端分发，零已知漏洞 |
| **开发/构建/测试依赖** | `npm audit` | 9（5 中 / 2 高 / 2 严重） | 8（3 中 / 3 高 / 2 严重） | 仅在本机/CI 构建与测试运行，不进入用户浏览器 |

### 剩余开发依赖漏洞说明与升级路线（未盲目执行 `--force`）

| 包 | 严重级别 | 来源链 | 风险评估与后续计划 |
| --- | --- | --- | --- |
| `tinypool` / `@vitest/mocker` / `vitest` | 严重 / 中 | `devDependencies.vitest@3.1.4` | 仅在本地/CI 跑单测，不运行不受信任代码；建议独立分支评估升级 `vitest@5` |
| `parse5` | 高 | `devDependencies.jsdom@26.1.0` | 仅用于测试环境 DOM 解析；建议随 `vitest` 同步升级至 `jsdom@31+` |
| `serialize-javascript` / `@rollup/plugin-terser` | 高 | `workbox-build`（`vite-plugin-pwa`） | 仅构建阶段生成 Service Worker 预缓存脚本；建议跟进 `vite-plugin-pwa` 上游大版本升级 |

> 注：本轮非破坏性 `npm audit fix` 已消除 `glob` 与 `minimatch` 漏洞。

---

## 二、API Key 存储与客户端加密云同步模型

1. **默认纯本机存储**：关闭一切登录后自动上传明文密钥的逻辑（已移除 `App.tsx` 与 `RoleplayPage.tsx` 的自动 push）。
2. **本机会话 / 持久可选**：
   - `持久保存在本设备` 默认勾选（个人常用设备免重填），取消勾选则退化为 `sessionStorage`，关闭标签页即销毁（推荐公共电脑使用）。
3. **主动开启的客户端 AES-256-GCM 加密云同步（默认关闭）**：
   - 实现：`src/lib/cryptoBox.ts`（原生 Web Crypto `PBKDF2-SHA256` 100,000 次迭代 + 随机 16 字节 salt + 随机 12 字节 IV + `AES-256-GCM`）。
   - 口令仅在浏览器内存用于加解密，**永远不上传服务端**；拒绝 6 位以下弱口令或明文上传。
   - 若检测到旧版云端明文记录，界面提示用户改为加密上传或一键清除云端副本。
4. **一键清除**：支持同时清除本机密钥与云端 `user_roleplay_configs` 记录。
5. **浏览器端残余风险提示**（已在 `RoleplayApiModal` 明示）：
   - 浏览器端 `localStorage` / `sessionStorage` 仍无法绝对抵御同源 XSS、恶意浏览器扩展或共享设备的物理访问。
   - 建议用户仅配置低额度专用子密钥，并定期在服务商后台轮换。

---

## 三、托管实时语音原子配额、全局预算上限与告警

已用 **Postgres 持久化原子事务** 彻底取代 Edge Function 进程内 `Map` 计数：

- 数据表：`public.voice_quota_daily`、`public.voice_budget_alerts`（均开启 RLS，撤销 `public / anon / authenticated` 全部权限，仅服务端 `service_role` 可访问）。
- 原子 RPC：`public.consume_voice_session_quota(p_user_id, p_user_limit, p_global_limit, p_cost_cents, p_global_budget_cents)`，使用 `pg_advisory_xact_lock(hashtext('voice_quota_' || v_day::text))` 严格串行化同日并发请求，消除跨实例竞态超发。
- 默认熔断阈值（可通过 Supabase Secrets 覆盖）：
  - 单用户每日通话上限：`MAX_DAILY_SESSIONS_PER_USER = 10`
  - 全站每日通话上限：`MAX_GLOBAL_DAILY_SESSIONS = 200`
  - 单次通话预估成本：`ESTIMATED_SESSION_COST_CENTS = 15`（¥0.15）
  - 全站每日预算上限：`MAX_GLOBAL_DAILY_BUDGET_CENTS = 2000`（¥20.00）
- 告警机制：达 **80% 预警线（`warn_80`）** 或 **100% 熔断线（`cap_100`）** 时，写入去重告警表 `voice_budget_alerts`；如配置 `BUDGET_ALERT_WEBHOOK_URL`，则异步发送 JSON 告警（超时 3 秒，不阻塞正常业务）。
- 失败关闭（Fail-Closed）：托管模式缺少 `SUPABASE_SERVICE_ROLE_KEY` 或配额 RPC 异常时返回 HTTP 503，绝不无限制放行。

---

## 四、Supabase RLS 权限审计矩阵

| 对象 | 类型 | RLS 开启 | `anon` 权限 | `authenticated` 权限 | 校验方式 |
| --- | --- | --- | --- | --- | --- |
| `public.user_word_progress` | 表 | 是 | 全部撤销 | 仅本人 CRUD（`auth.uid() = user_id`） | `security-rls.test.ts` |
| `public.user_vocab_book` | 表 | 是 | 全部撤销 | 仅本人 CRUD（`auth.uid() = user_id`） | `security-rls.test.ts` |
| `public.user_study_logs` | 表 | 是 | 全部撤销 | 仅本人 CRUD（`auth.uid() = user_id`） | `security-rls.test.ts` |
| `public.user_roleplay_configs` | 表 | 是 | 全部撤销 | 仅本人 CRUD（存 AES-GCM 密文） | `security-rls.test.ts` |
| `public.voice_quota_daily` | 表 | 是 | 全部撤销 | 全部撤销（仅 `service_role`） | `security-rls.test.ts` |
| `public.voice_budget_alerts` | 表 | 是 | 全部撤销 | 全部撤销（仅 `service_role`） | `security-rls.test.ts` |
| `public.delete_my_account()` | RPC | `security definer` | 撤销 | 仅允许注销本人 | `security-rls.test.ts` |
| `public.consume_voice_session_quota(...)` | RPC | `security definer` | 撤销 | 撤销（仅 `service_role`） | `security-rls.test.ts` |

> **上线操作提醒**：上述新增表与 RPC 已幂等写入 `supabase/schema.sql`，需在 Supabase SQL Editor 执行一次后在云端生效。
