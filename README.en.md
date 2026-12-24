<p align="center">
  <img src="./public/icon/rounded_image.png" alt="Mist for Weibo" width="96" />
</p>

<h1 align="center">Mist</h1>

<p align="center"><strong>A quieter place inside Weibo.</strong></p>

<p align="center">Apple-like materials · X-style three-column layout · Real Weibo under the hood</p>

<p align="right"><a href="./README.md">简体中文</a></p>

---

Mist replaces the weibo.com interface with a calm left navigation rail, a focused center timeline and a discovery rail for search, trends and super topics. You still sign in through Weibo itself; every post, like and reply lives in your original account. Only the way you read changes.

This is an independent redesign based on [nnecec/xb](https://github.com/nnecec/xb), released under the GPL-3.0.

## What is different

- **X-style information architecture** — three columns, four direct timeline tabs in the sticky header, custom follow groups behind one compact switcher, resizable columns and an extensible multi-column workspace.
- **Apple-inspired surfaces** — porcelain light mode (`#f5f5f7` background, white cards) and warm graphite dark mode (`#0c0c0f`), system fonts, translucent blurred toolbars, 24px rounded discovery cards, and a single restrained blue (`#0071e3`) for focus and active states.
- **Built for real accounts** — dozens of Weibo follow groups no longer flood the header. All four default timelines still switch in one click; custom groups open from the dropdown.
- **Everything still works** — official login and captcha flow, recommendations, following, special-follow, friends circle, custom groups, likes, reposts, comments, composing posts, videos, music, polls, articles, super topics, search, long posts, full-size media viewing, personal pages, multiple columns, browsing history, media download, share-as-image, custom fonts/themes and reduced-motion support.

## Install

Download `mist-*-chrome.zip` from [GitHub Releases](https://github.com/Snowkei/weibo-mist/releases), extract it, then open `chrome://extensions`, enable Developer mode and choose **Load unpacked**. Refresh weibo.com. Remove any older xb installation first so two extensions do not rewrite the same page.

Build from source with [Bun](https://bun.sh) and a current **Node.js LTS** (verified on Node.js 25.9 and Bun 1.4.2):

```bash
bun install
bun run build          # or bun run dev
```

Load `.output/chrome-mv3`. Firefox: `bun run build:firefox`.

## Verify

```bash
bun run compile
bun run test:unit
bun run lint
bun run build
```

## Credits and privacy

- Based on [xb](https://github.com/nnecec/xb) by nnecec. Original copyright lives with its authors; this derivative remains GPL-3.0. The optional upstream community-rating feature contacts the original xb rating service; other reading and interaction traffic goes directly to Weibo.
- There is no affiliation with Weibo or the upstream xb maintainers.
