# Mist · 雾微博 官网

零依赖、零构建的静态官网，位于 `site/`，可直接部署到 Cloudflare Pages。

## 本地预览

在仓库根目录执行：

```bash
python3 -m http.server 4173 --directory site
# 打开 http://127.0.0.1:4173
```

## 部署到 Cloudflare Pages

### 方式一：Wrangler 直接上传（推荐）

```bash
npx wrangler login
npx wrangler pages deploy site --project-name=mist-weibo
```

正式站点部署在 `https://mist-weibo.pages.dev`。以后改完页面，重复执行同一命令即可。根目录的 `wrangler.toml` 已声明 `pages_build_output_dir = "./site"`。

### 方式二：连接 Git 仓库

Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git：

- Repository：`Snowkei/weibo-mist`
- Production branch：`main`
- Build command：留空
- Build output directory：`site`
- Framework preset：None

### 方式三：直接上传文件夹

Cloudflare Dashboard → Workers & Pages → Create → Pages → Direct Upload，打包后上传 `site/` 目录即可。

## 配置说明

- `_headers`：Cloudflare Pages 原生响应头规则，开启 CSP、防点击劫持、资源缓存等安全与性能配置。
- `theme-init.js`：在首次绘制前恢复深浅色与氛围偏好，避免闪屏；已通过外部文件方式加载以符合 CSP。
- `app.js`：主题切换、移动端导航、滚动显现、Hero 轻量 3D 倾斜、七种氛围切换、通知标签切换、FAQ 手风琴。
- `assets/`：站点使用的品牌图标与 PWA/Apple Touch 图标。
- 页面不引用任何外部字体、CDN 脚本、统计工具或追踪器。
- 下载按钮统一指向 GitHub Releases 的 `latest` 地址，不在静态 HTML 里写死版本号。

## 自定义域名后建议补充

确定正式域名（例如 `mist.example.com`）后，可在 `index.html` 的 `<head>` 增加 canonical、`og:url` 与 `og:image` 绝对地址，并在 `robots.txt` 增加 Sitemap 指向。
