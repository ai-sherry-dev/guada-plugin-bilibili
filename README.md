# guada-plugin-bilibili

> **非官方插件。** 哔哩哔哩是哔哩哔哩公司的产品，本插件只使用公开 Web 接口与官方播放器嵌入，
> 与其无关，也未获得授权或认可。**仅供个人学习使用**，请遵守哔哩哔哩服务条款与当地法律法规。

GuaDa 的哔哩哔哩浮窗：可拖动/缩放、可最小化到悬浮球、自动连播，支持推荐/热门/排行/搜索/关注 UP/观看历史。

## 功能

- **六个频道**：推荐 / 热门 / 排行 / 精选 / 关注 / AI；推荐与 AI 带话题 chips
- **搜索**：视频搜索；输入 BV 号、av 号或视频链接可直接播放
- **关注 UP**：视频行内一键关注，关注频道聚合已关注 UP 的视频入口
- **观看历史**：记录标题/封面/UP，自动保存播放进度，可续播
- **播放体验**：官方播放器嵌入、自动连播、播完重播、上一个/下一个、随机播放
- **窗口形态**：普通 / 迷你 300×180 / 专注 / 全屏 / 最小化到悬浮球；窗口可拖拽、可缩放
- **快捷键**：`←`/`→` 上一个/下一个、`M` 迷你、`N` 专注、`Esc` 返回/关闭
- **持久化**：关注与历史写后端 `state.json`；窗口布局、播放进度、搜索历史存 localStorage

## 安装

插件页 → 安装插件：

```
local:D:\AI\guada_plugins\guada-plugin-bilibili
```

或发布后：

```
github:ai-sherry-dev/guada-plugin-bilibili
```

安装并启用后，页面右下角出现悬浮球，点击打开浮窗。

## 架构

```
index.js（后端，CommonJS）
├─ onLoad：注册 RPC / 图片代理路由 / overlay slot
├─ onStart：读取 getDataDir()/state.json，刷新一次站点 Cookie
├─ RPC：feed（热门/排行/搜索/UP 视频）、resolve（BV/av）、关注、历史
└─ 路由：GET image?url=  → 封面代理（*.hdslb.com / *.biliimg.com 白名单）

lib/
├─ http.js       UA/Referer、超时、Set-Cookie
├─ bili.js       公开 Web API 客户端、数据归一化、Cookie 刷新与缓存
├─ state.js      关注/历史原子写（0600）
└─ allowlist.js  图片域名白名单

frontend/dist/BilibiliOverlay.js（前端，IIFE + Vue render function）
├─ overlay slot：跨路由常驻的悬浮球与播放窗口
├─ 官方 player.bilibili.com iframe 播放
├─ 列表/搜索/关注/历史/帮助面板
└─ 迷你/专注/全屏/拖拽/缩放/快捷键
```

## 登录与大会员（桌面版）

- 桌面版浮窗标题栏的「登录」按钮会打开内嵌 B 站登录页，支持扫码登录。
- 登录 Cookie 由 Electron 默认会话保存，插件不读取、不写日志；播放器 webview 与登录页共享同一会话，因此大会员清晰度、会员视频可以在播放器内选择。
- 纯网页版没有 `<webview>`，无法可靠共享站点登录态；播放器 iframe 是否带登录取决于浏览器的第三方 Cookie 策略，插件无法保证。
- 登录后建议在播放器内手动选择清晰度；插件不绕过版权/会员校验。

## 数据与安全

- 关注列表与观看历史保存在 `getDataDir()/state.json`，权限 0600，原子写。
- 封面代理只允许哔哩哔哩图片域名，拒绝 localhost/私网/后缀伪装，避免被当成开放代理。
- 播放使用官方播放器 iframe；不下载、不转存视频。
- 插件无宿主沙箱，安装第三方插件请先审阅源码。

## 开发与测试

```bash
cd guada-plugin-bilibili
node --test test/*.test.js
```

测试覆盖：视频数据归一化、时长解析、Cookie 合并、关注/历史状态、图片白名单。

宿主联调：

1. 在 `D:\AI\ai_chat` 运行开发环境；
2. 插件页安装 `local:D:\AI\guada_plugins\guada-plugin-bilibili` 并启用；
3. 关闭设置页回到主界面，右下角悬浮球应存在；
4. 打开浮窗，推荐/热门/排行/搜索应能加载；
5. 点击视频应嵌入官方播放器播放；迷你/专注/全屏/最小化应保持播放。

## 已知边界

- 哔哩哔哩接口与风控可能变化；加载失败时界面会给出重试。
- 部分视频受版权/地区/会员限制，播放器内会提示，插件不绕过限制。
- 封面来自公开 CDN，个别图片可能失效，界面显示占位。
- 未做账号登录、弹幕发送、三连、下载、投屏。

## 许可

MIT。
