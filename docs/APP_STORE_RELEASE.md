# 拾词 iOS App Store 上架清单

原生工程位置：`ios/App/App.xcodeproj`（Capacitor 9 + SwiftPM，无需 CocoaPods）

## 1. 核心应用信息

| 字段 | 值 |
| --- | --- |
| 应用名称 | `拾词` |
| 官网域名 | `shici.com`（需确认拥有该域名控制权后再绑定 DNS） |
| Bundle ID | `com.shici.ios` |
| 版本号 | `2.0.0` |
| 最低系统 | `iOS 16.0` |
| 隐私政策 URL | `https://shici.com/legal/privacy.html` |
| 使用条款 / EULA URL | `https://shici.com/legal/terms.html` |
| 技术支持 URL | `https://shici.com/legal/support.html` |
| 出口合规 | 已在 `Info.plist` 设置 `ITSAppUsesNonExemptEncryption = false` |
| 隐私清单 | 已内置 `ios/App/App/PrivacyInfo.xcprivacy`（`NSPrivacyTracking = false`） |

> 绑定正式域名前，现有预览地址 `https://weijialiang2023.github.io/shici/` 与其 `/legal/*.html` 页面仍保持可访问。

## 2. App Store Connect 自动续费订阅商品（需创建）

在 **App Store Connect → App → 订阅** 中创建一个订阅群组 **`拾词 Pro 会员`**，并添加以下 3 个商品（与 `ios/App/App/Shici.storekit` 和 `src/lib/iap.ts` 完全一致）：

| 套餐 | Product ID | 周期 | 建议定价 |
| --- | --- | --- | --- |
| Pro 月卡 | `com.shici.ios.pro.monthly` | 1 个月 | `¥19` |
| Pro 学期卡 | `com.shici.ios.pro.semester` | 6 个月 | `¥69` |
| Pro 年卡 | `com.shici.ios.pro.yearly` | 1 年 | `¥119` |

> **Apple 3.1.1 合规已内置**：iOS 原生端自动隐藏网页端的外部购买链接与激活码输入框，仅展示 Apple StoreKit 2 订阅、「恢复购买」、「兑换 Apple 优惠码」、「管理订阅」与自动续费说明。

## 3. 绑定自定义域名与根路径部署

当前 WHOIS 显示 `shici.com` 已被第三方于 2001-11-03 注册。请在确认拥有目标域名后，再执行以下切换步骤（若改用其他域名，如 `getshici.com`、`shiciwords.com` 或 `shicistudy.com`，只需同步更新 `VITE_SITE_DOMAIN`、Bundle ID 与 3 个 Product ID）：

1. **Cloudflare Pages（推荐）**：
   - 将仓库接入 Cloudflare Pages，构建命令填 `npm run build:web:root`，输出目录填 `dist`。
   - 绑定自定义域名并配置环境变量 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`、`VITE_IOS_APP_STORE_URL`（上架后填入）。
2. **或 GitHub Pages**：
   - 在仓库 **Settings → Variables → Actions** 添加 `VITE_BASE_PATH` = `/`。
   - 在 **Settings → Pages → Custom domain** 填入你的域名并完成 DNS `CNAME` / `A` 记录解析与 HTTPS 证书签发（或提交 `public/CNAME`）。
3. **Supabase**：在 **Authentication → URL Configuration** 将 `Site URL` 与 `Redirect URLs` 加入正式域名（如 `https://shici.com/`），并重新部署 `roleplay-chat`、`roleplay-rtc-session` 与 `verify-apple-iap` Edge Functions。

## 4. 常用命令

```bash
# 根路径 Web 生产构建（用于自定义域名）
npm run build:web:root

# 重新打包前端并同步到 Xcode iOS 工程
npm run build:ios

# 在 Xcode 中打开工程
npm run ios:open
```

## 5. Xcode 打包上传 3 步走

1. 运行 `npm run ios:open` 打开 `ios/App/App.xcodeproj`。
2. 选中左侧 **`App` Target → Signing & Capabilities**：勾选 **Automatically manage signing**，在 **Team** 中选择你的 Apple Developer 账号。
3. 顶部设备选 **Any iOS Device (arm64)** → 菜单栏 **Product → Archive** → 完成后点击 **Distribute App → App Store Connect → Upload**。

## 6. App Review 审核备注模板（直接复制）

> 拾词是一款聚焦高中英语与文言实词的本地优先背词应用，全部 11 本词书无需登录即可离线使用。
> 1. **账号与注销**：账号登录仅用于多端进度同步与订阅权益绑定；登录后可在「统计与设置 → 注销并删除云端账号」一键永久删除账号与全部云端数据。
> 2. **订阅与恢复购买**：iOS 端仅使用 Apple StoreKit 2 自动续费订阅（月卡/学期卡/年卡），弹窗内提供「恢复购买」、「管理订阅」、「隐私政策」与「使用条款」。
> 3. **麦克风与 AI 声明**：仅在用户主动开启「情景口语」语音对话并二次授权后才请求麦克风权限；对话内容明确标注为 AI 模拟生成（非真人）。
