<p align="center">
  <img src="./public/icon/rounded_image.png" alt="Mist 雾微博" width="96" />
</p>

<h1 align="center">Mist · 雾微博</h1>

<p align="center"><strong>在微博里，留一页安静的地方。</strong></p>

<p align="center">Apple 质感 · X 式三栏 · 保留真实微博的完整能力</p>

<p align="right"><a href="./README.en.md">English</a></p>

---

Mist 会接管 weibo.com 的界面：左侧是安静的导航，中间是专注的阅读列，右侧是搜索、热搜与你关注的超话。你仍使用微博官方登录，发的每条微博、点的每个赞都还在原账号里——变的是看微博的方式。

这是一个基于 [nnecec/xb](https://github.com/nnecec/xb) 的独立重构版本，以 GPL-3.0 发布。

## 设计主张

- **像 X 一样组织信息** — 三栏桌面布局、主列顶部四个直达时间线标签、可拖拽的列宽与可扩展的多列工作区；常用操作不需要先进菜单。
- **像 Apple 一样克制材质** — 浅色是温润的瓷白 `#f5f5f7` 与白卡，深色是暖石墨 `#0c0c0f`；系统苹方 / SF 字体，半透明磨砂导航与 24px 大圆角卡片。默认「晨雾」以系统蓝 `#0071e3` 点题，其余背景各有成套强调色。
- **少即是多的一级导航** — 主页、探索、收藏、历史、通知、我的与发微博保持一步可达；通知聚合 @我、评论、赞、私信四个列表，默认打开私信。列管理、设置、深浅色、返回原页面收在底部工具区，整行文字和图标都可点击。
- **尊重你的分组** — 微博账号常有几十个自定义关注分组。Mist 不再把它们铺满标题栏，而是收进一个紧凑的「分组」菜单；切换仍是一次点击，时间线逻辑没有改变。

## 保留了哪些微博功能

Mist 是重新设计的页面，不是只能看的截图：

- **登录与账号**：沿用 weibo.com 官方 Cookie 登录与验证码流程，Mist 不另设账号，也不接管登录。
- **首页与信息流**：为你推荐、正在关注、特别关注、好友圈、自定义分组、刷新、加载更多；四类时间线直接切换，分组在菜单中切换。
- **与微博互动**：点赞、转发、评论、回复与发微博；视频、音乐、投票、文章、超话、话题和搜索都沿用原能力。
- **更好用的发微博页**：支持一次选择最多 9 张图片、预览与移除，上传后再连同正文发布；提供 @ 好友与热搜话题建议、表情选择，以及视频上传入口。
- **阅读体验**：长文展开、引用链、原图与视频查看、评论区、访客页与个人主页、沉浸式页头。
- **为重度用户准备的工具**：多列工作区（可增删、拖动、自定义列宽）、浏览历史、收藏入口、媒体下载、把微博生成为图片、自定义字体与主题。
- **更少干扰**：默认清理广告、推广和贴图干扰；跟随系统深浅色；支持系统的「减少动态效果」。
- **个性化与阅读细节**：热搜直接显示对应的热度值，内容区右下角提供回到顶部按钮；移除 Threads 模式，改为更轻的 X 式三栏。设置中提供纯净、晨雾、破晓、极光、余晖、海岸、夜樱七种背景，或使用自定义图片，并可调整背景强度。
- **每种光色都有自己的配色**：切换背景时，当前导航药丸、激活图标、标签下划线、焦点环、卡片描边、选中文字与热度胶囊会一起换色。破晓是玫粉、极光是青绿、余晖是陶橙、海岸是海蓝、夜樱是兰紫，并分别校准了浅色与深色两套值。未读角标始终保持同一种珊瑚红，作为不被主题染色的提醒信号。
- **轻而有迹可循的动效**：背景光晕缓慢呼吸，信息流首屏卡片按 42ms 节奏错峰落位，发现栏卡片悬停只上浮 2px，导航与未读角标有克制的弹性反馈。系统开启「减少动态效果」时，这些动效全部收起；自定义图片背景不会漂移。
- **iOS 27 玻璃按钮**：默认开启，设置 → 外观可切换。开启后按钮使用半透明渐变、内高光与柔和投影；关闭后回到平面的克制样式。设置项参考 [bilibili-margin](https://github.com/jiuyang5354/bilibili-margin)，按 Mist 的信息架构重新整理。

功能的服务端数据仍来自微博，Mist 只是浏览器中的界面重构。若微博改版，个别页面样式可能需要跟随调整。

## 安装（Chrome / Edge）

### 方式一：安装构建包

1. 打开 [GitHub Releases](https://github.com/Snowkei/weibo-mist/releases)，下载最新的 `mist-*-chrome.zip`。
2. 解压到一个固定目录。
3. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启「开发者模式」。
4. 选择「加载已解压的扩展程序」，选中解压后的目录。
5. 刷新已打开的 weibo.com 页面。若曾安装过 xb，请先移除旧扩展，避免两个版本同时改写页面。

### 方式二：从源码构建

要求 [Bun](https://bun.sh) 与较新的 **Node.js LTS**（本分支在 Node.js 25.9 / Bun 1.4.2 验证；如构建遇到 `lightningcss` 原生模块报错，请升级 Node）。

```bash
bun install
bun run build              # 开发调试：bun run dev
```

加载 `.output/chrome-mv3` 目录即可。Firefox 构建使用 `bun run build:firefox`，产物位于 `.output/firefox-mv2` 或 `.output/firefox-mv3`（以 WXT 输出为准）。

## 开发与验证

```bash
bun run compile            # TypeScript 类型检查
bun run test:unit          # Vitest：585 条单元测试
bun run lint               # oxfmt + oxlint
bun run build              # 生产构建
```

- `src/lib/weibo/`：数据适配、页面、组件、工作区与设置。
- `src/lib/weibo/components/home-timeline-header.tsx`：X 式首页标题区、四时间线标签与自定义分组菜单。
- `src/lib/weibo/components/navigation-rail.tsx`：左侧导航。
- `src/lib/weibo/components/right-rail.tsx`：搜索、热搜、超话发现栏。
- `src/assets/global.css`：Mist 的设计令牌（浅色、深色与材质）。
- `assets/mist-icon.svg`：雾波图标源文件。

## 隐私与致谢

- 扩展在本地运行；登录态来自浏览器里的微博官方 Cookie，Mist 不收集也不上传你的微博密码。具体数据流见 [PRIVACY_POLICY.md](./PRIVACY_POLICY.md)。
- 上游功能中的「用户评分」会访问 xb 的公共评分服务；这是原上游已经提供的可选能力。其余阅读、互动都直接与微博通信。
- 重构自 [nnecec/xb](https://github.com/nnecec/xb)，感谢原作者与社区；同时受 [BewlyBewly](https://github.com/BewlyBewly/BewlyBewly) 等开源项目启发。
- 本项目与微博官方及 xb 官方维护者没有隶属关系；界面、品牌与任何问题归 Snowkei 维护的 Mist 分支。
