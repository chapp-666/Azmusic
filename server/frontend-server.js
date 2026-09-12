/**
 * AZMUSIC 前端服务 (端口 3006, 域名 azmusic.azayu.top)
 * 1) 静态服务 dist/ (SPA 路由回退)
 * 2) /api 分流代理(保留完整路径, 与 azapp-login 用法一致):
 *    - /api/azmusic/* 与 /api/auth/oauth/login -> 8004 (数据/音频/OAuth 换 token)
 *    - 其余 /api/oauth/* 与 /api/auth/*          -> 8001 (azapp-login 授权/登录/验证码等)
 * 这样域名下所有接口同源可用,公网访问无跨域问题。
 */
const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3006;
// 前端静态目录在项目根目录的 dist/（server/frontend-server.js 的上一级）
const DIST_DIR = process.env.DIST_DIR || path.join(__dirname, '..', 'dist');
const DATA_BACKEND = process.env.DATA_BACKEND || 'http://127.0.0.1:8004';
const LOGIN_BACKEND = process.env.LOGIN_BACKEND || 'http://127.0.0.1:8001';

// 静态文件(带 SPA 回退)
app.use(express.static(DIST_DIR, { index: 'index.html' }));

// 1) AZMUSIC 数据后端: /api/azmusic/* + /api/auth/oauth/login -> 8004
app.use(createProxyMiddleware({
  target: DATA_BACKEND,
  changeOrigin: true,
  pathFilter: (p) => p.startsWith('/api/azmusic') || p.startsWith('/api/auth/oauth/login'),
  logger: console
}));

// 2) azapp-login: /api/oauth/* + 其余 /api/auth/* -> 8001
app.use(createProxyMiddleware({
  target: LOGIN_BACKEND,
  changeOrigin: true,
  pathFilter: (p) => p.startsWith('/api/oauth') || p.startsWith('/api/auth'),
  logger: console
}));

// SPA 回退(非 /api 路径)
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`AZMUSIC 前端服务已启动: http://0.0.0.0:${PORT}`);
  console.log(`  静态目录: ${DIST_DIR}`);
  console.log(`  /api/azmusic* + /api/auth/oauth/login -> ${DATA_BACKEND}`);
  console.log(`  /api/oauth* + /api/auth* -> ${LOGIN_BACKEND}`);
});
