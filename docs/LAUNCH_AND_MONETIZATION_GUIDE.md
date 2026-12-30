# 拾词上线、收款与冷启动实操清单（零黑话版）

技术、云函数、苹果验签、自动续费退款 Webhook、A4 熟词生义诊断卷、纠错闭环与漏斗统计均已全部部署就绪。下面**只列出需要用你本人账号点击的 5 件事**：

---

## 一、15 分钟上架 App Store 并开始收钱（iOS）

1. 打开 Terminal，运行 `npm run ios:open`，Xcode 会自动打开工程。
2. 在左侧点击 **`App`** → 右侧 **Signing & Capabilities** → 勾选 **Automatically manage signing** → **Team** 选你的 Apple 开发者账号（Bundle ID 已配好 `com.shici.ios`）。
3. 打开 [App Store Connect](https://appstoreconnect.apple.com/)：
   - **新建 App**：平台选 iOS，名称填 `拾词`，套装 ID 选 `com.shici.ios`。
   - **填写银行卡与税务**：进入「商务 → 协议、税务和银行业务」签署付费 App 协议并绑定收款银行卡（否则无法上架内购）。
   - **新建订阅商品**：进入 App →「订阅」→ 新建群组 **`拾词 Pro 会员`**，添加 3 个商品：
     - 月卡（1 个月，`¥19`）：`com.shici.ios.pro.monthly`
     - 学期卡（6 个月，`¥69`）：`com.shici.ios.pro.semester`
     - 年卡（1 年，`¥119`）：`com.shici.ios.pro.yearly`
   - **填自动续费/退款回调地址**：进入「App 信息 → App Store 服务器通知（V2）」：
     - 生产与沙盒 URL 都填：
       `https://mgzkwdukfvrzzkwjypil.supabase.co/functions/v1/apple-iap-webhook`
   - **填合规网址**：
     - 隐私政策：`https://shici-7ma.pages.dev/legal/privacy.html`
     - 技术支持：`https://shici-7ma.pages.dev/legal/support.html`
     - 使用条款 / EULA：`https://shici-7ma.pages.dev/legal/terms.html`
4. 回到 Xcode，顶部设备选 **Any iOS Device (arm64)** → 菜单 **Product → Archive** → 完成后点 **Distribute App → App Store Connect → Upload**。
5. 回到 App Store Connect 选中刚上传的构建版本，粘贴下面的审核备注并提交审核：

> 拾词是一款聚焦高中英语与文言实词的本地优先背词应用，全部 11 本词书无需登录即可离线使用。
> 1. **账号与注销**：登录仅用于多端进度同步与订阅权益绑定；登录后可在「统计与设置 → 注销并删除云端账号」一键永久删除账号与全部云端数据。
> 2. **订阅与恢复购买**：iOS 端仅使用 Apple StoreKit 2 自动续费订阅（月卡/学期卡/年卡），弹窗内提供「恢复购买」、「兑换 Apple 优惠码」、「管理订阅」、「隐私政策」与「使用条款」。
> 3. **麦克风与 AI 声明**：仅在用户主动开启「情景口语」并二次授权后请求麦克风权限；对话内容明确标注为 AI 模拟生成（非真人）。

---

## 二、10 分钟打通网页端 24 小时自动发卡收款（面包多 / 爱发电）

1. 注册并开通 [面包多](https://mbd.pub/) 或 [爱发电](https://afdian.com/)（选「自动发货 / 卡密商品」）。
2. 在终端运行一次命令生成 30 个月卡激活码（每行一个，直接复制贴进自动发卡库）：
   ```bash
   SUPABASE_SERVICE_ROLE_KEY=你的service_role密钥 node scripts/generate-codes.mjs --plan pro_monthly --count 30 --note "mianbaoduo-monthly"
   ```
   （学期卡把 `pro_monthly` 换成 `pro_semester`，年卡换成 `pro_yearly`）
3. 拿到你的商品购买链接后，加到 `.env` 和 GitHub 仓库变量里：
   - 变量名：`VITE_SHOP_URL`
   - 变量值：你的面包多 / 爱发电商品链接
   - 再运行一次部署命令：`npm run build:web:root && npx wrangler pages deploy dist --project-name shici --branch main`
   网页端「拾词 Pro 会员」弹窗就会自动出现 **「前往获取激活码」** 按钮，全程无需加微信手动发码。

---

## 三、前 50 个真实高中生冷启动（3 条 30 秒实拍视频脚本）

直接用手机录屏发小红书 / B 站学习区，引导评论区领取 7 天体验码或直接打开 `shici-7ma.pages.dev`：

1. **视频 1（文言痛点）**：翻开「兵 / 走 / 顾」字源脉络树
   - 开头 Hook：「高中背文言实词别再死背一排解释了，看清『本义 → 引申义』一秒记牢。」
2. **视频 2（英语痛点）**：翻开 `address` / `course` / `novel` 的「考场熟词生义」红框对比
   - 开头 Hook：「阅读理解明明认识这个词却选错？高考最爱考的熟词生义全标出来了。」
3. **视频 3（打印刚需）**：点开「统计与设置 → 生成 A4 考前错词诊断卷」切换「试卷 + 独立答案页」
   - 开头 Hook：「背了一周总是忘的那几个词，一键生成 A4 默写卷+熟词生义+独立答案页直接打印。」

---

## 四、跑出第一批付费后，花 ¥55 升级国内极速体验

1. **¥35/年**：去阿里云 / 腾讯云买一个简短 `.cn` 域名（如 `shicibook.cn` / `ishici.cn`），在 **Cloudflare Pages → `shici` → Custom domains** 绑定，构建变量填 `VITE_SITE_DOMAIN`。
2. **¥20**：去阿里云百炼开通 `DASHSCOPE_API_KEY`，填进 **Supabase → Edge Functions → Secrets**，并加两项：
   - `HOSTED_CHAT_PROVIDER = bailian`
   - `HOSTED_TTS_PROVIDER = bailian`
   无需改任何代码，AI 口语对话立刻走国内直连节点。

---

## 五、每天 10 秒看经营与成本监控

```bash
# 查看 7 天活跃、次日回访率、Pro 转化漏斗、A4 打印数与待处理纠错词条
SUPABASE_SERVICE_ROLE_KEY=你的密钥 node scripts/growth-funnel-report.mjs

# 查看今日托管 AI 成本、毛利与重度用户告警
SUPABASE_SERVICE_ROLE_KEY=你的密钥 node scripts/monitor-cost-report.mjs
```
