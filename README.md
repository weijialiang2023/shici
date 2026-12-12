# 拾词 · 高中英语与文言实词 (v2.0)

> **上线与开启云登录极速清单**：
> 1. **Supabase 建表**：在 Supabase Dashboard → **SQL Editor** 中粘贴并运行 [supabase/schema.sql](supabase/schema.sql)（已支持幂等重复执行），确认 **Authentication → Providers → Email** 已启用。
> 2. **配置 GitHub Secrets**：在仓库 **Settings → Secrets and variables → Actions → Secrets** 中新增 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`（留空则自动降级为纯本地模式）。
> 3. **一键上线**：在本地执行 `git push origin main`，GitHub Actions 将自动完成测试、构建 `/shici/` 产物并部署到 GitHub Pages。

聚焦**高中英语**与**高中文言实词**的双科背词应用，采用 **Local-First（本地优先）+ Supabase 云同步**架构，支持 **Web / PWA / Tauri v2 桌面端**跨端运行。

## 核心特性

- **极简三入口架构**：
  - **今日背词**：打开即学，直接呈现待复习/待新学词条与 4 级间隔重复评分（`不认识 / 模糊 / 认识 / 很熟`）。
  - **词书与生词本**：内置完整 6 本词库（10,799 词条：高考英语核心词、高中文言实词 120、文言实词全库 1200 及拓展词库），按单元分片加载、即时搜索、收藏与错词管理。
  - **统计与设置**：12 周学习热力图、记忆曲线间隔分布、Supabase 账号同步、本地 JSON 导入导出（兼容 v1.x 备份）、浅色/深色/跟随系统主题与发音设置。
- **双科专属卡片**：
  - **英语词卡**：音标、Web Speech 发音、高考高频释义、真题风格例句（支持点击隐藏/显示中文译文）、高频搭配与派生词。
  - **文言实词卡**：拼音、一词多义分条展示、课内经典例句与出处、词类活用/通假字/古今异义高亮标签、辨析提示。
- **桌面全键盘操作**：`Space` 翻面、`1-4` 评分、`R` 朗读、`S` 收藏。
- **本地优先 + 零延迟**：词库拆分为 `public/data/manifest.json` + 单元 JSON 分片，首次加载后缓存于 IndexedDB（Dexie.js），断网可用。

---

## 本地开发

```bash
npm install
npm run dev
```

常用命令：

```bash
npm run migrate:vocab   # 从 data/books/*.json 重新生成分片词库与搜索索引
npm run typecheck       # TypeScript 类型检查
npm test                # 运行 Vitest 单元测试（SRS、Dexie、同步合并、备份恢复）
npm run build           # 生产构建（含 PWA Service Worker 与内容 Hash）
```

---

## Supabase 云同步配置（可选）

不配置环境变量时，应用自动降级为**纯本地离线模式**，所有学习数据安全保存在本地 IndexedDB，并可随时通过 JSON 导出备份。

如需开启多端云同步：

1. 在 [Supabase](https://supabase.com/) 创建项目。
2. 打开 **SQL Editor**，粘贴并执行 [supabase/schema.sql](supabase/schema.sql)（自动创建 `user_word_progress`、`user_vocab_book`、`user_study_logs` 三张表、索引与严格的 RLS 行级安全策略）。
3. 在 **Authentication → Providers** 确认已启用 **Email** 登录。
4. 复制 `.env.example` 为 `.env.local` 并填入项目凭证：

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
```

5. 游客在本地背词后登录/注册账号，系统会自动将本地游客记录无损合并至云端账号；后续读写均先写本地 IndexedDB，再后台增量双向同步（`updated_at` 最新优先）。

---

## GitHub Pages 自动部署

仓库已内置 [.github/workflows/pages.yml](.github/workflows/pages.yml)。推送到 `main` 分支后自动执行类型检查、单元测试、构建与部署。

如需在 GitHub Pages 线上启用云同步，可在仓库 **Settings → Secrets and variables → Actions → Variables** 中添加 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`。

---

## Tauri v2 桌面端打包

项目已完成 `src-tauri/` 桌面端工程配置（窗口标题、最小尺寸、图标与构建钩子）。

在安装 [Rust 工具链](https://rustup.rs/) 及系统依赖（macOS Xcode Command Line Tools / Windows WebView2）后，在项目根目录执行一行命令即可打包当前平台的桌面安装包（`.dmg` / `.app` / `.msi` / `.deb`）：

```bash
npm run tauri:build
```

本地桌面端开发调试：

```bash
npm run tauri:dev
```
