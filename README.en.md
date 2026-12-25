<p align="center">
  <img src="./public/icon/rounded_image.png" alt="Mist for Weibo" width="96" />
</p>

<h1 align="center">Mist</h1>

<p align="center"><strong>A quieter place inside Weibo.</strong></p>

<p align="center">Apple-like materials · X-style three-column layout · Real Weibo under the hood</p>

<p align="right"><a href="./README.md">简体中文</a></p>

<p align="center"><a href="https://mist-weibo.pages.dev"><strong>Official website · mist-weibo.pages.dev</strong></a></p>

---

Mist replaces the weibo.com interface with a calm left navigation rail, a focused center timeline and a discovery rail for search, trends and super topics. You still sign in through Weibo itself; every post, like and reply lives in your original account. Only the way you read changes.

This is an independent redesign based on [nnecec/xb](https://github.com/nnecec/xb), released under the GPL-3.0.

## What is different

- **X-style information architecture** — three columns, horizontal timeline tabs at the top of Home and Follow groups, resizable columns and an extensible multi-column workspace.
- **Apple-inspired surfaces** — porcelain light mode (`#f5f5f7` background, white cards) and warm graphite dark mode (`#0c0c0f`), system fonts, translucent blurred toolbars and 24px rounded discovery cards. The default Mist preset accents focus and active states with `#0071e3`; every other backdrop brings its own complete accent palette.
- **Built for real accounts** — Home keeps recommendations, following, special-follow and friends-circle as its top tabs, and the `＋` button pins custom follow groups there in any order. The dedicated Follow groups page puts every custom group in a horizontal, reorderable tab strip; the column-manager entry stays hidden for now.
- **Reorderable tabs for Explore and Saved** — Explore channels (Hot, Local, Entertainment and more) plus Favorites and Likes now live in horizontal tab strips instead of title dropdowns. Open the sort mode and drag a tab by its left grip to move it, or reset to the default order. The same drag-by-grip pattern works for pinned Home groups and the Follow groups page. Changes apply immediately, persist locally and travel with Settings → Backup & Restore.
- **Everything still works** — official login and captcha flow, recommendations, following, special-follow, friends circle, custom groups, likes, reposts, comments, composing posts, videos, music, polls, articles, super topics, search, long posts, full-size media viewing, personal pages, multiple columns, browsing history, media download, share-as-image, custom fonts/themes and reduced-motion support.

## Personalization & newer details

- **One inbox, four views**: Notifications now holds mentions, comments, likes and direct messages, with direct messages selected by default.
- **Better compose**: attach up to nine images with previews, insert @mentions and trending #topics from suggestions, pick emoji, or open the video uploader.
- **Personal backdrop**: choose Pure, Morning Mist, Dawn, Aurora, Afterglow, Coast or Night Blossom, or use your own image, with adjustable intensity. The Threads layout has been removed.
- **Chroma that follows the mood**: each backdrop tunes its own light and dark values for the active navigation pill, accented icons, tab underline, focus ring, card borders, selection and heat pills. Dawn uses rose, Aurora teal, Afterglow amber, Coast ocean blue and Night Blossom violet. Unread badges stay the same coral red in every theme so the signal never fades into decoration.
- **Motion with restraint**: ambient light drifts slowly, the first feed cards settle in on a 42ms stagger, discovery cards lift 2px on hover, and navigation and unread badges give a quiet spring response. All of it yields to the system Reduce Motion setting, and custom photo backdrops stay still.
- **Polished details**: trend entries show their heat values, a back-to-top button appears at the lower right of the feed, and every bottom-left rail control is clickable across its full text-and-icon row.
- **Optional glass buttons**: a toggle in Appearance adds translucent iOS 27-inspired highlights and soft elevation; settings draw on categories from jiuyang5354/bilibili-margin.
- **Contextual composing** — topic pages and search results now share a floating bottom-right compose action pre-filled with the current `#topic#`; advanced-search results include the same action inside the dialog.
- **Your own reach & likers** — your own posts show a reading-reach metric when Weibo returns `reads_count`; clicking a detail like count opens the list of users who liked it.
- **One original detail composer** — the Operations setting controls the original inline detail flow: one bottom input for commenting and reposting, with a single click switching its purpose. In the detail composer and reply box, the image action sits inline beside the emoji button with real previews; the main post composer keeps its descriptive image control.
- **Backup & restore** — the Backup & restore settings module exports all local settings as a versioned JSON file and restores them atomically after validation. Backups can contain API keys, so keep them private.
- **In-app navigation hierarchy** — Home, Follow groups, Explore, Favorites, History, Notifications and Profile are peer destinations, so switching between them never shows a back button. Back appears only after drilling into a topic, search, profile or post detail and unwinds Mist's own stack. A post opened from Notifications or History returns to that exact Mist section; a directly opened detail falls back to its profile parent or Home instead of leaving Mist.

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
