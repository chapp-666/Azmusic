# AZMUSIC 技术架构文档

> 版本: 1.0 | 日期: 2026-08-09

## 1. 总体架构

AZMUSIC 采用「纯前端 SPA + 外部统一账号服务」的架构。音乐数据为前端 mock（音频文件静态托管），账号体系复用 Azapp 统一用户中心（AzappLogin）。

```
┌────────────────────────────────────────────────────────┐
│                     浏览器 / WebView                     │
│  ┌──────────────────────────────────────────────────┐  │
│  │                 React 18 SPA                      │  │
│  │  Pages(路由) → Components → Stores(Zustand)      │  │
│  │        │                      │                  │  │
│  │  mock 数据(albumStore)   playerStore(Audio)      │  │
│  │        │                      │                  │  │
│  │  userStore ── fetch /api ─────┼──────────────────│  │
│  └────────┼──────────────────────┼──────────────────┘  │
│           │                      │                     │
│    /assets/albums/*.mp3    /api/auth/* (Vite 代理)     │
└───────────┼──────────────────────┼─────────────────────┘
            ▼                      ▼
    静态资源服务器           AzappLogin 服务
   (public/ 目录)          (Node.js, 端口 8000)
```

- **开发环境**：Vite dev server（:3000），`/api` 前缀代理到 AzappLogin（:8000），音频/封面走 `public/`。
- **生产环境**：`dist/` 由 Nginx 等托管，`/api` 反向代理到 AzappLogin。
- **原生端（Capacitor）**：webDir 为 `dist/`，`androidScheme: https`；`/api` 由 AzappLogin 配置跨域（CORS）后直连，或经网关。

## 2. 技术选型

| 模块 | 选型 | 理由 |
|------|------|------|
| UI 框架 | React 18 + TS | 与 Azkpop 一致，生态成熟 |
| 构建 | Vite 6 | 秒级 HMR，产物优化 |
| 样式 | Tailwind CSS 3 | 设计令牌统一，主题可换色 |
| 状态 | Zustand 5 | 轻量、无样板，适合播放器状态 |
| 路由 | React Router 7 | 声明式路由，支持嵌套布局 |
| 播放 | 原生 HTMLAudioElement | 无额外依赖，WebView/桌面通用 |
| 图标 | lucide-react | 与 Azkpop 一致的图标库 |
| 原生打包 | Capacitor 8 | Android/iOS/桌面统一 |

## 3. 设计令牌（品牌）

- 品牌色 **primary**（紫罗兰系）：`50 #F5F3FF → 950 #2E1065`，主色 `600 #7C3AED`。
- 中性色 **surface**（灰阶）：`50 #FAFAFA → 950 #1A1A2E`。
- 播放条：玻璃态（backdrop-blur + 半透明白渐变 + 细边框 + 高光）。
- 卡片：圆角 `rounded-xl` + 阴影 `shadow-card`，hover 上浮。
- 占位封面：按标题哈希选取渐变色块 + 首字，保证无封面时界面完整。

## 4. 状态管理

### 4.1 playerStore（播放核心）

- 持有 `HTMLAudioElement` 单例，`initializeAudio()` 在 App 挂载时创建并绑定事件：
  - `timeupdate` → 同步 `currentTime` / `duration`
  - `ended` → 单曲循环重播，否则 `next()`
- `play(track, clickPosition)`：加入播放列表（去重）并播放，记录点击位置供播放条展开动效。
- `playAll(tracks)`：整单/整歌手播放。
- `next/prev`：支持随机（shuffle）、循环模式（off/all/one）。
- `removeFromPlaylist`：移除时若为当前曲目则自动切歌。
- 音频文件缺失时 `play()` 静默失败，界面与交互不受影响。

### 4.2 albumStore（内容数据）

- `initializeData()` 从 `src/mocks/index.ts` 装载 20 张专辑、约 80 首曲目、10 位歌手，并组装「歌手 → 专辑」关系。
- 查询：`getAlbumById / getArtistById / getTrackById`。
- 排序：`sortAlbums(by, order)`。
- 搜索：`searchTracks / searchAlbums / searchArtists`（大小写不敏感）。
- 榜单：`getHotTracks / getNewAlbums / getTopAlbums`（基于 popularity / createdAt）。

### 4.3 userStore（对接 AzappLogin）

- `API_BASE = import.meta.env.VITE_LOGIN_URL || "http://localhost:8000"`。
- 会话：Cookie（`credentials: "include"`）+ 可选 `Authorization: Bearer <token>`。
- 本地持久化键：`azmusic_user` / `azmusic_token` / `azmusic_refresh_token`。
- `checkAuth()` 启动时校验会话；后端不可达时保留本地登录态（降级可用）。
- `adaptUser()` 将 AzappLogin 返回的 `{id, account, nickname, avatarUrl, email, phone}` 适配为前端 `User`。
- 收藏（favorites）为前端本地状态，随 user 一起持久化。

## 5. 登录对接（AzappLogin）

AzappLogin 的认证接口约定（`routes-json/auth.js`）：

| 接口 | 方法 | 请求体 | 说明 |
|------|------|--------|------|
| `/api/auth/captcha` | GET | - | 图形验证码 `{captchaId, question}` |
| `/api/auth/login` | POST | `{account, password, captchaId, captchaAnswer}` | 密码登录，成功写会话 Cookie |
| `/api/auth/send-code` | POST | `{email}` | 发送邮箱验证码（60s 限频） |
| `/api/auth/login-with-code` | POST | `{email, code, nickname?}` | 验证码登录，新用户自动注册 |
| `/api/auth/register` | POST | `{account, password, nickname, email?, captchaId, captchaAnswer}` | 注册 |
| `/api/auth/check` | GET | - | 会话检查 |
| `/api/auth/logout` | POST | - | 登出（需认证） |
| `/api/auth/oauth/login` | GET | `?code=&client_id=&redirect_uri=` | OAuth 授权码换用户（桌面/安卓） |

**CORS 说明**：Web 端开发用 Vite 代理同源访问，无需跨域；原生端（Capacitor）直连时，AzappLogin 需允许来源并配置 `COOKIE_DOMAIN` / `COOKIE_SAME_SITE=none; COOKIE_SECURE=true`（HTTPS）。

## 6. 数据模型

```ts
Track  { id, name, artist, artistId, albumId, albumName, duration, audioUrl, cover }
Album  { id, name, artist, artistId, cover, releaseDate, type, tracks[], popularity, createdAt, ... }
Artist { id, name, avatar, bio, fans, albums[] }
User   { id, uid, nickname, avatar, tags, isMember, favorites{ tracks[], albums[], artists[] } }
```

## 7. 扩展指南

### 批量导入歌曲（管理后台）

- 入口：管理后台 → 专辑管理 →「导入歌曲」（`ImportSongsModal`）。
- 识别链路：`parseMusicFile`（music-metadata-browser 读标签）→ 缺失时 `inferWithDeepSeek`（文件名推断）→ 人工审查。
- **上传链路（temp → 正式）**：音频先 PUT 到服务器临时文件夹（`/api/azmusic/audio/temp/:id`）→ AI 整理（`organizeAlbumsWithAI` 对新专辑改名/主题色封面）→ `commitAudioFiles` 调 `POST /api/azmusic/audio/commit` 把临时文件 `rename` 进正式目录（`/api/azmusic/audio/:id`）。commit 前临时文件不可播放，commit 后任意设备可流式播放。
- 存储：音频 Blob 同时存入 IndexedDB（`fileStorage.ts`，key = track.id），曲目记录 `fileId` 字段；播放器 `applySource()` 优先按 `fileId` 取本地文件，否则走服务器流式 URL。
- DeepSeek API Key 存于 localStorage（`azmusic_deepseek_key`），仅用于请求 `api.deepseek.com/chat/completions`。

### 新增专辑/曲目

1. 音频文件放入 `public/assets/albums/<albumId>/曲名.mp3`。
2. 在 `src/mocks/index.ts` 的 `mockAlbums` 增加专辑对象（`tracks` 用 `makeTracks` 生成）。
3. （可选）专辑封面 `cover.jpg` 放入同目录，并把 `cover` 字段改为对应路径。

### 新增页面

1. `src/pages/` 新建页面组件。
2. `src/pages/index.ts` 导出。
3. `src/App.tsx` 注册路由（需布局则放入 `<Route element={<Layout />}>` 内）。

### 修改主题色

编辑 `tailwind.config.js` 的 `primary` 色阶与 `src/index.css` 的 `--color-primary` 即可整体换肤。

## 8. 已知限制

- 收藏为本地存储，换设备/浏览器不同步（可后续对接后端收藏接口）。
- 榜单热度为静态模拟值（popularity），无真实播放计数。
- 音频缺失时播放条可展开但无声音（正常降级行为）。
