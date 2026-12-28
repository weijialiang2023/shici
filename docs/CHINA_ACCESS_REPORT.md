# 国内网络访问可用性与延迟实测报告

> **重要说明（诚实边界）**：以下数据是在本机开发工作站网络环境下通过 `npm run probe:access`（`scripts/probe-china-access.mjs`）实测得到的参考结果，**不代表**中国大陆家庭宽带、校园网或三大运营商（电信 / 联通 / 移动）无代理 4G/5G 真实环境下的连通率。正式面向国内高中生推广前，请按文末「3 步自测指引」在无代理国内网络复测。

## 1. 本机实测数据（2026-12-28T16:01:39Z，超时阈值 6000 ms）

| 类别 | 目标服务 | 端点 | HTTP 状态 | 耗时 | 连通判定 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 静态托管 | GitHub Pages 首页 | `https://weijialiang2023.github.io/shici/` | `200` | `1526 ms` | 可达 | 首跳 TLS/握手偏慢，跨网波动大 |
| 词库分片 | GitHub Pages 词库索引 | `https://weijialiang2023.github.io/shici/data/manifest.json` | `200` | `340 ms` | 可达 | 连接复用后较快 |
| 云同步与登录 | Supabase 鉴权健康接口 | `https://mgzkwdukfvrzzkwjypil.supabase.co/auth/v1/health` | `401` | `1511 ms` | 可达 | 未携带 `apikey` 返回 401 属正常响应，证明 TCP/TLS 通畅 |
| 英语配图 | Wikipedia REST 配图 | `https://en.wikipedia.org/api/rest_v1/page/summary/apple` | `200` | `1324 ms` | 可达 | 国内无代理网络通常**不可达**，已做多图源与失败占位 |
| 国内实时语音 | 阿里云百炼 DashScope | `https://dashscope.aliyuncs.com/` | `404` | `2285 ms` | 可达 | 根路径无页面返回 404 属正常，业务路径为北京节点接口 |

> 注：探测脚本已严格脱敏，**不会**打印或记录 `VITE_SUPABASE_ANON_KEY` 或任何 API Key。

## 2. 风险评估（中国大陆无代理环境预期）

- **高风险（大概率不可达）**：`en.wikipedia.org`、`commons.wikimedia.org` —— 必须支持可替换图源（`VITE_IMAGE_PROXY_URL`）和本地自定义上传/粘贴助记图，且失败时不得出现破图。
- **中风险（晚高峰/部分省市丢包或超时）**：`weijialiang2023.github.io`、`*.supabase.co` —— 依托 PWA Service Worker 离线缓存和 IndexedDB 本地优先架构，**已缓存用户仍可流畅背词**，但首次打开、新词书分片拉取与跨设备云同步体验会受影响。
- **低风险（国内直连节点）**：阿里云百炼（`dashscope.aliyuncs.com` 北京节点） —— 为国内低延迟语音首选。

## 3. 国内真实网络 3 步自测指引（无代理复测）

1. **手机断 Wi-Fi 测（4G/5G 流量）**：关闭任何代理/加速器，分别用微信外浏览器/Safari 打开 `https://weijialiang2023.github.io/shici/`，记录首次出现「开始背词」按钮的秒数，以及翻开一个英语词卡点「看图助记」能否出图。
2. **校园/家庭宽带测**：在同一无代理电脑终端运行以下命令，直接获得与上表同格式的实测 JSON：
   ```bash
   npm run probe:access
   ```
3. **三网对照（可选）**：若需精确了解电信/联通/移动/教育网各地差异，可把上述 4 个域名分别投入公开拨测平台（如 17CE / 拨测）跑一次全国 HTTPS GET 延迟快照，将平均耗时与丢包率贴回 `docs/CHINA_DEPLOYMENT_PLAN.md` 决策是否立即启动国内迁移。
