# 拾词 · 高中英语与文言实词 (v2.0)

> **上线与开启云登录极速清单**：
> 1. **Supabase 建表**：在 Supabase Dashboard → **SQL Editor** 中粘贴并运行 [supabase/schema.sql](supabase/schema.sql)（已支持幂等重复执行），确认 **Authentication → Providers → Email** 已启用。
> 2. **配置 GitHub Secrets**：在仓库 **Settings → Secrets and variables → Actions → Secrets** 中新增 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`（留空则自动降级为纯本地模式）。
> 3. **一键上线**：在本地执行 `git push origin main`，GitHub Actions 将自动完成测试、构建 `/shici/` 产物并部署到 GitHub Pages。

聚焦**高中英语**与**高中文言实词**的移动端/跨端背词应用，采用 **Local-First（本地优先）+ Supabase 云同步**架构，支持 **Web / PWA 离线安装 / Tauri v2 桌面端**。

## 核心特性

- **极简三入口 + 学后口语拓展**：
  - **今日背词**：首屏突出展示「待复习」与「今日新词」数量及开始按钮，支持「翻卡」与「渐进测练」（按熟练度从认词选义 → 看义想词 → 语境拼写升级；文言实词侧重语境辨义与一词多义按义项轮换巩固），手机端评分栏吸底于拇指可及区，支持一键撤销评分、间隔重现错词、本轮错词清单与再练错词。
  - **词书与生词本**：内置 **11 本分阶词库（16,572 词条）**，涵盖初中英语 1600、中考文言实词 80、高中英语 3500、文言实词精讲 120、高中文言重点字词 1200、剑桥 KET/PET、剑桥雅思真题高频、雅思全库、托福学术及大学四六级；支持按单元分片按需下载、即时检索、熟词生义筛选及收藏/错词管理。
  - **统计与设置**：隔天与 7 天后记忆留存正确率、词汇量分层估测、12 周热力图、记忆间隔分布、每日复习上限与积压自动减负、高/初中年级分学期推词、Supabase 云同步与 v1/v2 JSON 备份导入导出。
  - **词境口语巩固（背词完成后可选按需加载）**：将本轮刚学或易错英语词汇带入真实对话场景，结束后查看用词反馈。
- **双科专属卡片**：
  - **英语词卡**：音标、Web Speech 朗读、高考高频释义与熟词生义标注、语境例句（支持隐藏译文）、高频搭配与词族、按需助记配图。
  - **文言实词卡**：拼音、一词多义分条展示并配对应课内例句与出处、词类活用/通假字/古今异义高亮标签、字源引申脉络图。
- **桌面全键盘操作**：`Space` 翻面、`1-4` 评分、`Z` 撤销、`R` 朗读、`S` 收藏、`M` 脉络图、`I` 助记图。
- **本地优先 + 离线可用**：词库拆分为 `public/data/manifest.json` + 单元 JSON 分片，首次加载后持久化缓存于 IndexedDB（Dexie.js），配合 PWA Service Worker 断网可继续背词。

---

## 本地开发与校验

```bash
npm install
npm run dev
```

常用命令：

```bash
npm run audit:vocab     # 扫描 data/books/*.json 输出词库质量与待人工核对清单
npm run migrate:vocab   # 从 data/books/*.json 重新生成 public/data/ 分片与搜索索引
npm run typecheck       # TypeScript 类型检查
npm test                # 运行 Vitest 单元测试（SRS、Dexie 迁移/撤销、词库、同步、备份等）
npm run build           # 生产构建（/shici/ 子路径 + PWA Service Worker）
```

---

## Supabase 云同步配置（可选）

不配置环境变量时，应用自动降级为**纯本地离线模式**，所有学习数据保存在本地 IndexedDB，并可随时通过 JSON 导出备份（兼容旧版 `shici.state.v1` 与 v2 JSON）。

如需开启多端云同步：

1. 在 [Supabase](https://supabase.com/) 创建项目。
2. 打开 **SQL Editor**，粘贴并执行 [supabase/schema.sql](supabase/schema.sql)（创建 `user_word_progress`、`user_vocab_book`、`user_study_logs` 三张表、索引与 RLS 行级安全策略）。
3. 在 **Authentication → Providers** 确认已启用 **Email** 登录。
4. 复制 `.env.example` 为 `.env.local` 并填入：

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
```

---

## GitHub Pages 与 Tauri 桌面端

- **GitHub Pages**：内置 [.github/workflows/pages.yml](.github/workflows/pages.yml)，默认部署路径 `/shici/`。
- **Tauri v2 桌面端**：配置位于 `src-tauri/`，安装 [Rust 工具链](https://rustup.rs/) 与系统编译依赖后执行：

```bash
npm run tauri:build
```
