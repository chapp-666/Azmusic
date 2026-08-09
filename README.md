# AZMUSIC - 大众音乐平台

> 一套代码、三端齐发：**Web 网页端 · Windows 桌面客户端 · Android 安卓客户端**。
> 本仓库采用多分支管理：`main`（文档/公共配置）、`windows`、`android`、`web` 三个业务分支分别承载各端完整代码与安装包，互不混杂。

---

## ① 项目整体介绍

AZMUSIC 是一款面向**大众音乐**（华语流行等）的音乐播放与分享平台，采用 **React 18 + TypeScript + Vite** 构建核心播放器，并借助 **Electron**（Windows 桌面端）与 **Capacitor 8**（Android 客户端）实现一套前端代码三端运行。

- **开发用途**：提供一个可自部署、可扩展的完整音乐平台方案 —— 包含播放器、专辑/歌手/排行榜体系、AI 辅助歌曲导入、账号体系与多端打包发布，适合作为个人音乐站或团队内部分享平台的落地模板。
- **账号体系**：直接对接 **Azapp 统一用户中心（AzappLogin）** 的 `/api/auth` 接口，实现"一处登录、全平台通用"。
- **项目参考**：架构与设计思路参考了 [Azkpop](https://github.com/azayu/Azkpop)（KPOP 音乐分享平台）。

### 核心功能

- 🎧 **完整播放器**：播放/暂停、上一首/下一首、进度拖动、音量控制、随机播放、单曲/全部循环、播放列表管理
- 💿 **专辑体系**：专辑列表（按热度/发行时间排序）、专辑详情、播放全部
- 🎤 **歌手体系**：歌手列表、歌手详情、热门歌曲、专辑汇总
- 🏆 **排行榜**：热门歌曲榜、新歌速递榜、热门专辑榜
- 🔍 **搜索**：歌曲/专辑/歌手三合一搜索
- 📥 **批量导入**：拖拽导入 mp3/flac，自动识别 ID3/Vorbis 标签，标签缺失时用 DeepSeek AI 推断，审查后自动入库（音频存浏览器本地 IndexedDB）
- ❤️ **收藏体系**：登录后收藏歌曲、专辑、关注歌手（本地存储）
- 🔐 **统一账号**：对接 AzappLogin 的密码登录、邮箱验证码登录、注册、图形验证码
- 📱 **多端部署**：Web / Windows 桌面端 / 安卓客户端（Capacitor）

### 技术栈

| 类别 | 选型 |
|------|------|
| 框架 | React 18 + TypeScript |
| 构建 | Vite 6 |
| 样式 | Tailwind CSS 3（紫罗兰品牌色） |
| 状态管理 | Zustand（player / album / user 三个 store） |
| 路由 | React Router 7 |
| 图标 | lucide-react |
| Windows 客户端 | Electron 43 + electron-builder（NSIS 安装包 / 便携版） |
| Android 客户端 | Capacitor 8 + Gradle（Android Studio 工程） |
| 登录对接 | AzappLogin（Azapp 统一用户中心 `/api/auth`） |

---

## ② 三大端详细简介

### Windows 客户端（`windows` 分支）

| 项 | 说明 |
|----|------|
| 形态 | Electron 桌面应用，直接加载 Web 构建产物（`dist/`） |
| 源码 | `electron/`（主进程 `main.cjs`）、`src/`（渲染层 React 源码）、`public/` |
| 安装包 | `release/` 目录：`AZMUSIC Setup 1.0.0.exe`（NSIS 安装版）、`AZMUSIC 1.0.0.exe`（便携版） |
| 运行环境 | Windows 10 / 11（x64），无需预装 Node 或浏览器 |
| 文件结构 | `electron/` 主进程与图标脚本；`build/` 打包图标；`release/` 打包产物 |

### Android 客户端（`android` 分支）

| 项 | 说明 |
|----|------|
| 形态 | Capacitor 8 原生 Android 工程，WebView 承载应用 UI |
| 源码 | `android/`（完整 Android Studio 工程：`app/`、`gradle/wrapper`、`capacitor.settings.gradle` 等）+ `src/` + `capacitor.config.ts` |
| 安装包 | `release/AZMUSIC-1.0.0-debug.apk`（Debug 签名，可直接安装体验） |
| 运行环境 | Android 8.0+（含 WebView），x86/ARM 通用 APK |
| 文件结构 | `android/app/src/main/` 原生入口；`android/app/build.gradle` 构建脚本；Gradle 8.14 包装器内置，无需预装 Gradle |

### Web 网页端（`web` 分支）

| 项 | 说明 |
|----|------|
| 形态 | 纯前端静态站点（React 源码 + Vite 构建为 HTML/CSS/JS） |
| 源码 | `src/`、`public/`、`index.html`、`vite.config.ts` 等 |
| 服务端 | `server/`（Node 静态文件服务与扫描上传脚本）、`deploy/`（部署脚本与发布包） |
| 运行环境 | 现代浏览器（Chrome/Edge/Firefox/Safari）；开发需 Node.js ≥ 18 |
| 文件结构 | `src/pages/` 页面、`src/components/` 组件、`src/stores/` 状态、`src/mocks/` 音乐数据 |

---

## ③ 本地部署教程

> 前置条件：Node.js ≥ 18（构建用）；登录功能依赖 AzappLogin 服务（可选，未启动时仅登录/注册不可用）。

### Web 网页端

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务（默认 http://localhost:3000，/api 已代理到 http://localhost:8000）
npm run dev

# 3. 生产构建（产物在 dist/，纯静态文件）
npm run build
npm run preview   # 本地预览
```

生产部署：将 `dist/` 交给 Nginx 等静态服务器，SPA 路由回退到 `index.html`，`/api` 反向代理到 AzappLogin。完整配置见 `docs/DEPLOYMENT.md`。

### Windows 客户端

```bash
# 方式一：直接安装
# 下载 release/ 下的 AZMUSIC Setup 1.0.0.exe 双击安装（或运行便携版 AZMUSIC 1.0.0.exe）

# 方式二：从源码构建
npm install
npm run electron:build    # 产出 NSIS 安装包 + 便携版到 release/
npm run electron:dev      # 开发模式运行
```

### Android 客户端

```bash
# 方式一：直接安装
# 将 release/AZMUSIC-1.0.0-debug.apk 传到手机，允许"未知来源"后安装

# 方式二：从源码构建
npm install
npm run android:build     # 自动 build + cap sync + gradle assembleDebug
npm run android:open      # 用 Android Studio 打开 android/ 工程调试
```

> 安卓端访问登录接口属跨域场景，推荐部署统一 HTTPS 网关/域名，或参考 `docs/DEPLOYMENT.md` 第 4 节配置 CORS 与 Cookie。

### 放置音频文件（三端通用）

大众音乐受版权保护，音频需自行准备（无音频时界面与交互完全可用，仅无法出声）：

- **推荐**：进入「管理后台 → 专辑管理 → 导入歌曲」，拖入 mp3/flac 文件，自动读取 ID3/Vorbis 标签，缺失时可用 DeepSeek API Key 让 AI 推断，审查后入库；
- **手动**：将音频放入 `public/assets/albums/<albumId>/曲名.mp3`（文件名需与 `src/mocks/index.ts` 中 `audioUrl` 一致），封面命名为 `cover.jpg`/`cover.png` 放入同目录。

---

## ④ 项目目录结构（分支对应关系）

```
Azmusic/
├── [main 分支] 统一项目说明与公共配置
│   ├── README.md              # 本文件（项目总览 / 三端简介 / 部署 / 目录 / 版本）
│   ├── docs/                  # 开发文档：PRD、技术架构、部署文档
│   ├── LICENSE                # MIT 开源协议
│   ├── .gitignore             # 公共忽略规则
│   └── .env.example           # 环境变量示例（AzappLogin 地址）
│
├── [windows 分支] Windows 桌面端
│   ├── electron/              # Electron 主进程源码（main.cjs / build-icon.ps1）
│   ├── src/ + public/         # 渲染层 React 源码与静态资源
│   ├── build/                 # 打包图标
│   └── release/               # ★ 可执行安装包（Setup 安装版 + 便携版 .exe）
│
├── [android 分支] Android 客户端
│   ├── android/               # 完整 Android Studio 工程（app / gradle wrapper / capacitor 配置）
│   ├── src/ + public/         # 共享 Web 源码（cap sync 同步进 APK）
│   ├── capacitor.config.ts    # Capacitor 原生打包配置
│   └── release/               # ★ APK 安装包（AZMUSIC-1.0.0-debug.apk）
│
└── [web 分支] Web 网页端
    ├── index.html + src/      # React/Vite 前端源码（页面/组件/状态/mock 数据）
    ├── public/                # 站点图标、manifest、字体
    ├── server/                # Node 静态服务与扫描上传脚本
    ├── deploy/                # 部署脚本与发布压缩包
    └── vite.config.ts 等      # 构建配置（Tailwind / TS / PostCSS）
```

> 三个业务分支各自独立、互不混杂：`main` 仅存文档与公共配置，不存放任何一端源码与安装包；各端安装包同时通过 GitHub Releases 发布（见文末）。

---

## ⑤ 版本更新说明 / 开源协议 / 使用注意事项

### 版本更新说明

| 版本 | 日期 | 内容 |
|------|------|------|
| v1.0.0 | 2026-08-09 | 首个正式版本：完整播放器、专辑/歌手/排行榜/搜索、AI 批量导入、AzappLogin 账号对接，发布 Windows 安装包（NSIS + 便携版）与 Android APK |

各端版本与 Release 对应关系：

- Windows：`v1.0.0-windows`（附件：`AZMUSIC Setup 1.0.0.exe`、`AZMUSIC 1.0.0.exe`）
- Android：`v1.0.0-android`（附件：`AZMUSIC-1.0.0-debug.apk`）
- Web：随 `main` 分支持续迭代，无独立安装包

### 开源协议

本项目基于 **MIT License** 开源，详见 [LICENSE](./LICENSE)。可自由使用、修改、商用与分发，需保留版权声明。

### 使用注意事项

1. **音频版权**：歌曲文件受版权保护，请使用自有版权或已授权音频，本项目不提供任何音频内容；
2. **登录依赖**：登录/注册依赖 AzappLogin 统一用户中心，未启动时站点浏览、播放、收藏不受影响；`VITE_LOGIN_URL` 默认 `http://localhost:8000`，生产环境改为实际地址（见 `.env.example`）；
3. **Android 包签名**：仓库内 APK 为 Debug 签名，适合体验与内测；正式发布请配置 release 签名（keystore）后执行 `npm run android:release`；
4. **文件大小**：Windows 安装包约 110MB，通过 Git LFS 管理，拉取分支时请确保已安装 `git-lfs`；
5. **环境变量**：`.env` 属于本地配置（已被忽略），请勿提交任何真实密钥。

---

## 相关文档

- [产品需求文档 (PRD)](./docs/PRD.md)
- [技术架构文档](./docs/tech-architecture.md)
- [部署文档（Web / 桌面 / 安卓）](./docs/DEPLOYMENT.md)
