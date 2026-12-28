# Stage 5 性能与体验报告

> 测量基准：本地 `vite preview --port 4191`（`/shici/` 子路径），375×812 移动端视口，深浅色双模式，无缓存首访。基线提交：`681c75e`。

## 1. 首屏 Bundle 体积对比（Vite 产物）

| 指标 | 优化前 (`681c75e`) | 优化后（Stage 5） | 变化 |
| --- | --- | --- | --- |
| 入口脚本 `index-*.js`（raw） | `319.10 kB` | `108.43 kB` | **-66.0%** |
| 入口脚本 `index-*.js`（gzip） | `100.00 kB` | `36.85 kB` | **-63.2%** |
| 初始必载 JS 合计（`index` + `react` + `dexie`, raw） | `642.10 kB` | `431.73 kB` | **-32.8%** |
| 初始必载 JS 合计（gzip） | `203.46 kB` | `138.72 kB` | **-31.8%** |
| PWA 预缓存条目（`dist/sw.js`） | - | `40 entries (1302.77 KiB)` | 全部拆分 chunk 均已纳入离线预缓存 |

### 已拆分为按需懒加载的独立 Chunk

| Chunk | Raw | Gzip | 触发时机 |
| --- | --- | --- | --- |
| `examPriorityWords-*.js` | `90.81 kB` | `27.05 kB` | 仅当选择「完形/阅读/语法/翻译」等题型优先模式时下载 |
| `gradeOrder-*.js` | `43.00 kB` | `17.48 kB` | 仅当选择特定年级/学期时下载 |
| `WenyanCard-*.js` | `33.34 kB` | `8.26 kB` | 仅在进入背词页且遇到文言词条时下载 |
| `StudySessionView-*.js` | `28.81 kB` | `6.88 kB` | 首屏后空闲预取 / 点击「开始背词」时加载 |
| `sync-*.js` | `10.99 kB` | `3.45 kB` | 仅在已登录或触发云同步时下载 |
| `vocabEstimator-*.js` | `5.90 kB` | `3.12 kB` | 仅在统计页或高三词频编排时下载 |
| `auth-*.js` | `3.45 kB` | `1.70 kB` | 仅在认证弹窗或回跳报错解析时下载 |
| `secondaryMeanings-*.js` | `0.91 kB` | `0.53 kB` | 仅在翻卡答案区或题型加权时下载 |
| `supabase-*.js` | `233.16 kB` | `61.01 kB` | 仅在配置并启用云登录会话时下载 |
| `RoleplayPage-*.js` | `221.00 kB` | `69.23 kB` | 仅在切换到「情景口语」标签时下载 |

## 2. 大文件拆分结果

| 文件 | 拆分前行数 | 拆分后行数 | 抽离模块 |
| --- | --- | --- | --- |
| `src/lib/examModes.ts` | `1,535` | `426` | `src/lib/examPriorityWords.ts` (1,152) |
| `src/App.tsx` | `1,278` | `788` | `src/lib/queueBuilder.ts` (441), `src/components/AppShell.tsx` (186), `src/lib/theme.ts`, `src/lib/gradeOptions.ts` |
| `src/components/RoleplayRoom.tsx` | `2,401` | `1,789` | `src/components/roleplay/{RoleplayHeader,RoleplayMissionCard,RoleplayTranscriptList,RoleplayVoiceConsole,RoleplayConsentModal,RoleplaySafetyModal}.tsx` + `roleplayRoomHelpers.ts` |

## 3. 375×812 真机视口实测（浅色 & 深色）

| 检查项 | 浅色模式 | 深色模式 |
| --- | --- | --- |
| `DOMContentLoaded` | `21 ms` | `20 ms` |
| 「开始背词」主按钮可见耗时 | `77 ms` | `69 ms` |
| 主按钮底边 Y 坐标（视口 812px） | `392 px`（首屏完整可见） | `392 px`（首屏完整可见） |
| 非阻塞「新手 3 步开始」引导卡片 | 可见（位于主卡片下方，可跳过） | 可见（位于主卡片下方，可跳过） |
| 跳到主要内容链接（`#main-content`） | 已就位 | 已就位 |
| 4 标签横向溢出（`scrollWidth > 375`） | `today/roleplay/library/stats` 均为 `false` | `today/roleplay/library/stats` 均为 `false` |
| 控制台报错 / 4xx-5xx 请求 | `0 / 0` | `0 / 0` |

> 注：以上全部 4 个标签在完整点击遍历后，仍**未**下载 `examPriorityWords-*.js`、`gradeOrder-*.js` 或 `supabase-*.js`。

## 4. 弱网与无障碍改进

- `src/lib/vocab.ts`：新增 `fetchJsonWithTimeout`（12s 超时 + `AbortController` 自动清理），防止弱网下词书目录/分片无限挂起。
- `src/components/study/TodayHome.tsx`：新增队列分片加载失败的中文错误提示与「重试加载」按钮，以及不遮挡首屏的非阻塞「新手 3 步开始」卡片。
- `src/components/AppShell.tsx`：新增 `跳到主要内容` skip-link、`#main-content` 焦点目标，以及 `aria-live="polite"` / `role="alert"` 状态通知。
- `src/index.css`：优化浅色 `--warn`（`#9e4427`）、`--amber`（`#7a5216`）与深色 `--muted`（`#9aa6b3`）对比度。

## 5. 验证结果

- `npm run qc:vocab -- --no-write`：11 本词书 / 16,572 词，**确定错误 0**。
- `npm run typecheck`：**0 错误**。
- `npm test`：**21 个测试文件 / 97 个测试全部通过**（含新增 `queue-builder.test.ts` 与 `roleplay-room-helpers.test.ts`）。
- `npm run build`：**成功（0 警告）**。
- `npm run test:e2e`：**6 / 6 全部通过**（含断网 PWA 与情景口语）。
