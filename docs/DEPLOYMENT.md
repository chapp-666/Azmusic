# AZMUSIC 部署文档

> 覆盖：Web 静态部署、Windows 桌面端、安卓客户端，以及生产环境对接 AzappLogin 的配置说明。

## 0. 前置条件

- Node.js ≥ 18（构建用）
- AzappLogin 统一用户中心服务已部署并可通过网络访问（登录功能依赖）

## 1. 构建

```bash
npm install
npm run build        # 产物输出到 dist/
```

构建产物为纯静态文件，不依赖 Node 运行时。

## 2. Web 部署（Nginx 示例）

将 `dist/` 上传到服务器，Nginx 配置：

```nginx
server {
    listen 80;
    server_name azmusic.example.com;

    root /var/www/azmusic;
    index index.html;

    # SPA 路由回退
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 音频/封面等静态资源缓存
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # 登录/注册接口反向代理到 AzappLogin
    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        # 若 AzappLogin 依赖 Cookie 会话,需保留 Cookie
        proxy_set_header Cookie $http_cookie;
    }
}
```

HTTPS（推荐）：用 certbot 申请证书后增加 `listen 443 ssl;` 并做 80 → 443 跳转。

> 若 AzappLogin 部署在独立域名，构建时设置 `VITE_LOGIN_URL=https://login.example.com`，并在 AzappLogin 侧配置 CORS 允许 `azmusic.example.com`。

## 3. Windows 桌面端

### 方案 A：Electron（推荐，成熟稳定）

1. 构建 Web 产物：`npm run build`。
2. 新建 `electron/` 目录，最小化配置：

```bash
npm init -y
npm install --save-dev electron
```

`electron/main.js`：

```js
const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../public/favicon.svg'),
    webPreferences: { contextIsolation: true },
  });
  win.loadFile(path.join(__dirname, '../dist/index.html'));
  // 或加载远程地址: win.loadURL('https://azmusic.example.com')
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
```

打包：

```bash
npm install --save-dev electron-builder
# package.json 增加:
#   "main": "electron/main.js"
#   "build": { "appId": "com.azayu.azmusic", "files": ["dist/**", "electron/**"] }
npx electron-builder --win
```

产物：`dist/win-unpacked/` 或安装包（NSIS）。

> 登录接口：桌面端直接访问 AzappLogin 时需跨域；建议桌面端也通过本机反代或让 AzappLogin 允许 `file://` / 本地源访问。更稳妥的做法是桌面端加载远程 Web 地址。

### 方案 B：Tauri（轻量，Rust 工具链）

`npm install -D @tauri-apps/cli`，初始化 `src-tauri`，将 `dist` 作为前端资源，`tauri build` 产出 Windows 安装包。适合追求小体积的场景。

## 4. 安卓客户端（Capacitor）

项目已内置 Capacitor 配置（`capacitor.config.ts`，appId `com.azayu.azmusic`）。

### 首次初始化

```bash
npm install
npx cap add android
```

### 构建并同步

```bash
npm run build          # 生成 dist/
npx cap sync android   # 同步到原生工程
```

### 构建 APK

```bash
npm run android:build     # debug APK（自动 build + sync + gradle assembleDebug）
npm run android:release   # release APK（需配置签名）
npm run android:open      # 用 Android Studio 打开工程
```

### 安卓端访问后端说明

- Capacitor 默认以 `https://localhost` 加载本地 Web 资源，直接 fetch `http://<ip>:8000/api` 属于跨域。
- 方案 1：AzappLogin 配置 CORS 允许安卓来源，并在构建时设置 `VITE_LOGIN_URL=https://login.example.com`。
- 方案 2（推荐）：部署统一 HTTPS 网关/域名，Web 与安卓共用同一套 API 域名，Cookie 设置 `COOKIE_DOMAIN=.example.com; COOKIE_SAME_SITE=none; COOKIE_SECURE=true`（需 HTTPS）。
- 若使用 OAuth 登录流程：`client_id=azmusic`，`redirect_uri` 为应用地址。

## 5. 生产环境 AzappLogin 对接清单

| 项 | 值 | 说明 |
|----|----|------|
| 前端域名 | `https://azmusic.azayu.top` | 生产环境访问地址 |
| OAuth 客户端 | `client_id=azmusic` | 已在 AzappLogin `data/clients.json` 注册 |
| OAuth 回调 | `https://azmusic.azayu.top/oauth/callback` | 已加入客户端 redirect_uris 白名单 |
| `VITE_LOGIN_URL` | `https://login.example.com` 或留空走同域 `/api` | 构建时注入 |
| CORS | 允许 Web 域名 / 原生来源 | AzappLogin 侧配置 |
| `COOKIE_DOMAIN` | `.example.com` | 跨子域共享会话 |
| `COOKIE_SAME_SITE` | `none` + `COOKIE_SECURE=true` | 跨站 Cookie 需 HTTPS |
| 音频/CDN | `public/assets/albums` 可挂 CDN | 大文件走缓存 |

## 6. 常见问题

**Q：登录提示「网络错误,无法连接登录服务」**
A：检查 AzappLogin 是否启动、`VITE_LOGIN_URL` 是否可达；Web 开发模式检查 3000 → 8000 代理是否生效。

**Q：点击播放没有声音**
A：确认音频文件已放入 `public/assets/albums/<albumId>/曲名.mp3` 且文件名与 mock 一致；浏览器音频自动播放策略需要用户交互触发（本项目均为点击触发，符合策略）。

**Q：安卓打包后图片/音频 404**
A：确认执行了 `npm run build` 后再 `npx cap sync android`，`dist` 内容需完整同步。
