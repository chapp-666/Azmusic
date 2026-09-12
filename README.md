# AZMUSIC · 大众音乐分享平台

一个自建的音乐库与分享平台：后端用**零依赖纯 Node** 实现（JSON 文件持久化），前端为单页应用，支持专辑 / 歌手管理、音频上传、收藏同步、公开歌单与播放量榜单。

## ✨ 功能特性

- **音乐库** — 专辑、歌手、公告三类数据统一维护
- **音频上传** — 支持「临时上传 → 确认入库」两段式流程（便于接入 AI 自动整理）
- **在线播放** — 按曲目 ID 直接读取 / 下载音频文件
- **收藏同步** — 曲目 / 专辑 / 歌手收藏，按用户跨设备同步
- **歌单** — 创建、编辑、公开 / 私有、按播放量排序
- **播放量统计** — 单曲与歌单播放量自增，热门榜单实时排序
- **管理端** — 全量数据覆盖保存、重置、批量整理

## 🧱 技术栈

| 层 | 选型 |
|---|---|
| 后端 | Node.js（零依赖 `http` 模块） |
| 持久化 | JSON 文件 |
| 前端 | 单页应用（已构建产物位于 `dist/`） |
| 代理 | Express + http-proxy-middleware |

## 📁 目录结构

```
azmusic/
├── server/
│   ├── server.js            # 数据后端（端口 8004）
│   ├── frontend-server.js   # 前端静态服务 + API 代理
│   └── scan-upload.js       # 批量扫描 / 上传音频
├── dist/                    # 前端构建产物（index.html、assets/、manifest.json）
├── data/                    # 运行时数据（azmusic-data.json、收藏、歌单、播放量）
└── package.json
```

## 🔌 主要接口

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/azmusic/data` | 返回全量数据 `{albums, artists, announcements}` |
| `PUT` | `/api/azmusic/data` | 覆盖保存全量数据 |
| `DELETE` | `/api/azmusic/data` | 清空数据（恢复出厂） |
| `POST` | `/api/azmusic/play-count` | 单曲播放量 +1 |
| `PUT` | `/api/azmusic/audio/temp/:id` | 上传音频到临时目录 |
| `POST` | `/api/azmusic/audio/commit` | 临时文件正式入库 |
| `PUT` | `/api/azmusic/audio/:id` | 上传音频文件 |
| `GET` | `/api/azmusic/audio/:id` | 读取 / 播放音频 |
| `GET` `PUT` | `/api/azmusic/favorites/:userId` | 读取 / 保存用户收藏 |
| `GET` `POST` | `/api/azmusic/playlists` | 歌单列表 / 创建歌单 |
| `POST` | `/api/azmusic/playlists/:id/play` | 歌单播放量 +1 |

## 🚀 快速开始

```bash
npm install
node server/server.js          # 数据后端，默认 8004
node server/frontend-server.js # 前端服务
```

## 📌 说明

- 仓库已移除音频、封面图、字体等媒体文件，以及 `data/` 运行时数据与历史 `dist.bak.*` 构建备份。
- 音频文件与 `data/azmusic-data.json` 需要自行准备（或通过 `scan-upload.js` 批量导入）。

## 📄 License

MIT
