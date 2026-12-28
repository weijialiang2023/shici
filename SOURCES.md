# 数据、素材、字体与依赖来源说明（SOURCES）

> 说明：本文件为「拾词」工程内部的来源盘点清单，用于版权合规核查与后续商业化替换决策。本文档不构成法律意见。

---

## 一、软件依赖与开源许可证

以下依赖版本与许可证均来自当前仓库 `node_modules/*/package.json` 实测清单：

### 运行时依赖（dependencies）

| 包名 | 版本 | 许可证 | 用途 |
| --- | --- | --- | --- |
| `react` | `19.3.1` | MIT | 前端界面框架 |
| `react-dom` | `19.3.1` | MIT | React 浏览器渲染 |
| `dexie` | `4.4.7` | Apache-2.0 | IndexedDB 本地优先存储 |
| `@supabase/supabase-js` | `2.120.0` | MIT | 可选云端认证与双向同步 |
| `lucide-react` | `0.511.0` | ISC | 界面矢量图标 |

### 开发与构建依赖（devDependencies）

| 包名 | 版本 | 许可证 |
| --- | --- | --- |
| `vite` | `6.4.6` | MIT |
| `@vitejs/plugin-react` | `4.7.0` | MIT |
| `vite-plugin-pwa` | `1.3.0` | MIT |
| `tailwindcss` | `4.3.5` | MIT |
| `@tailwindcss/vite` | `4.3.5` | MIT |
| `typescript` | `5.9.3` | Apache-2.0 |
| `vitest` | `3.2.7` | MIT |
| `jsdom` | `26.1.0` | MIT |
| `fake-indexeddb` | `6.2.9` | Apache-2.0 |
| `@playwright/test` | `1.66.1` | Apache-2.0 |
| `@tauri-apps/cli` | `2.13.0` | Apache-2.0 OR MIT |
| `@types/node` | `22.20.8` | MIT |
| `@types/react` | `19.3.3` | MIT |
| `@types/react-dom` | `19.3.0` | MIT |

---

## 二、字体、图标与配图来源

| 类别 | 具体内容 | 来源 / 许可证 | 商用注意事项 |
| --- | --- | --- | --- |
| **字体** | `-apple-system`, `PingFang SC`, `Songti SC`, `Georgia`, `ui-monospace` | 100% 调用操作系统本地字体栈，未随包分发任何第三方字体文件，未请求外部字体 CDN | 无字体打包授权风险 |
| **应用图标** | `public/assets/{favicon.svg,apple-touch-icon.png,icon-192.png,icon-512.png}` | 本项目原创绘制 | 自有版权 |
| **UI 图标** | `lucide-react` | ISC License | 保留许可证声明即可 |
| **单词网图（按需）** | `https://en.wikipedia.org/api/rest_v1/page/summary/{word}` 返回缩略图 | Wikipedia / Wikimedia Commons（单张图片按其页面标明的 CC BY-SA / 公版协议） | 商业化使用需保留署名/链接或替换为可商用图源 |
| **用户自定义助记图** | 用户自行粘贴或上传至浏览器本地 `IndexedDB` (`word_media`) | 用户本地设备，不上传至开发者服务器 | 用户需自行确保上传图片不侵权 |

---

## 三、词库数据来源盘点（11 本词书 + 4 份辅助数据）

| 文件 | 词书 / 数据名 | 条目数 | 当前来源状态 | 审核状态 |
| --- | --- | ---: | --- | --- |
| `data/books/curated.json` | 文言实词精讲 120 | 120 | **公版古籍 + 统编教材常见名篇核对**（阶段一结构化核定） | 机审 303 义项 / 待审 45 义项（待语文教师签字转 `human_verified`） |
| `data/books/zhongkao_wenyan.json` | 中考文言实词 80 | 80 | 从 `curated.json` 抽取（同 `word.id`） | 同上 |
| `data/books/wenyan.json` | 高中文言重点字词 1200 | 1,200 | Unit 1–6 同 `curated.json`；Unit 7–33 为历史新华字典/《说文》抓取源，**未获商用授权** | Unit 7–33 全部标 `unreviewed`（可浏览、不入测验） |
| `data/books/gaokao.json` | 高中英语 3500 | 3,663 | 历史 v1 词库汇总（部分释义/例句原始授权链不明） | 阶段二严重错误 0 |
| `data/books/zhongkao.json` | 初中英语 1600 | 1,600 | 从 `gaokao.json` 按词频/基础度分层抽取 | 同上 |
| `data/books/cambridge_pet.json` | 剑桥 KET / PET 核心词 | 1,500 | 从 `gaokao.json` 抽取 | 同上 |
| `data/books/cambridge_ielts.json` | 雅思核心交叉词 | 1,512 | 由 `ielts.json` 与 `gaokao`/`cet4`/`cet6` 交集生成（已移除未证实「真题高频」宣称） | 同上 |
| `data/books/ielts.json` | 雅思必背全库 | 3,426 | 历史 v1 词库（含 152 条待替换模板例句） | 152 条标记 `template-example-pending` |
| `data/books/toefl.json` | 托福学术核心词 | 1,081 | 由 `cet6`/`ielts` 交集与拓展学术词生成 | 阶段二严重错误 0 |
| `data/books/cet4.json` | 四级核心词汇 | 1,162 | 历史 v1 词库（原始授权链不明） | 阶段二严重错误 0 |
| `data/books/cet6.json` | 六级进阶词汇 | 1,228 | 历史 v1 词库（原始授权链不明） | 阶段二严重错误 0 |
| `public/data/wenyan-etymology.json` | 文言 120 字源脉络图 | 120 | 本项目结合公版古籍字理整理 | 随阶段一持续校对 |
| `public/data/gaokao-secondary-meanings.json` | 高考熟词生义标注 | 200+ | 本项目教学整理 | 建议随教学反馈迭代 |
| `public/data/exam-packs.json` | 题型表达/写作句型包 | - | 本项目原创教学整理 | 建议随教学反馈迭代 |
| `public/data/vocab-bands.json` | 词汇量分级参数与校准池 | - | 基于上述词书生成的分级索引 | 随词库更新重算 |

---

## 四、来源不明内容清单与合法替代方案（待商业化前拍板）

1. **英语历史词库释义与例句（`gaokao` / `cet4` / `cet6` / `ielts` 及衍生词书，含 152 条 `ielts` 模板例句）**
   - 风险说明：原始 v1 数据缺乏可追溯的书面授权协议，直接用于商业收费存在版权争议风险。
   - **替代方案 A（开源免费/低成本）**：采用 Wiktionary / Kaikki（`CC BY-SA 3.0/4.0`，需署名并相同方式共享）+ Tatoeba 例句库（`CC BY 2.0 FR`）+ ECDICT（MIT 协议，需逐层复核释义来源）。许可费用约 **¥0**，需 1–2 周数据清洗与人工抽检。
   - **替代方案 B（商业词典授权）**：向 Oxford Learner's / Collins / Merriam-Webster / 有道词典等申请商用 API 或离线词库授权。参考费用：**约 ¥20,000–¥150,000+/年**（视 MAU、是否离线分发而定）。

2. **文言拓展词库 Unit 7–33（1,080 词，新华字典/《说文》旧源）**
   - 风险说明：部分现代汉语释义来自受版权保护的现代辞书；《说文》原文属公版但缺乏语境例句和今译。
   - **替代方案 A（公版古籍 + 教师审校）**：以 CText / 维基文库公版传世古籍为书证来源，配合一线语文教师编写今译与审校（导入本仓库 `data/review/` CSV 工作流）。参考费用：教师审校约 **¥50–¥150/小时**（1,000 词全量精校约 **¥3,000–¥8,000**）。
   - **替代方案 B（古汉语辞书机构授权）**：洽谈中华书局、商务印书馆等授权，需商务谈判报价。

---

## 五、考试品牌无关联声明

> **「剑桥 / Cambridge / KET / PET」** 为剑桥大学出版社与考评部（Cambridge University Press & Assessment）相关商标；
> **「雅思 / IELTS」** 为英国文化教育协会、IDP 教育集团与剑桥大学考评部共同持有商标；
> **「托福 / TOEFL」** 为美国教育考试服务中心（ETS）商标。
>
> **「拾词」为独立学习工具，与上述任何考试机构均不存在隶属、合作、认可、授权或赞助关系。** 相关词书名称仅用于描述学习目标与词汇阶段。
