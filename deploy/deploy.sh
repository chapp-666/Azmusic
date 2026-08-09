#!/usr/bin/env bash
# ============================================================
# AZMUSIC 前端 + AzappLogin 一键部署脚本(Windows Git Bash 下运行)
# 用法: cd Azmusic && bash deploy/deploy.sh
# 前置: 可 SSH 登录 192.168.101.69(Azapp 用户),执行时输入密码或已配免密
# ============================================================
set -e

SRV="Azapp@192.168.101.69"
# ↓↓↓ 按服务器实际情况修改这两个路径 ↓↓↓
REMOTE_WEB="/opt/azmusic/dist"     # 服务器上 azmusic.azayu.top 站点根目录(即 dist 内容所在)
REMOTE_LOGIN="/opt/AzappLogin"     # 服务器上 AzappLogin 项目目录
# ↑↑↑ 若服务器上 AzappLogin 用 systemd/pm2 管理,把"重启"步骤换成对应命令 ↑↑↑

AZAPP_LOGIN="/c/Users/阿泽Aza/Documents/Kaifa_venue/Linux/Html/AzappLogin"

echo "== 1/4 部署前端 dist 到 $SRV:$REMOTE_WEB =="
scp -r dist/* "$SRV:$REMOTE_WEB/"

echo "== 2/4 同步 AzappLogin 改动文件 =="
scp "$AZAPP_LOGIN/server-json.js"      "$SRV:$REMOTE_LOGIN/"
scp "$AZAPP_LOGIN/routes-json/auth.js" "$SRV:$REMOTE_LOGIN/routes-json/"
scp "$AZAPP_LOGIN/data/clients.json"   "$SRV:$REMOTE_LOGIN/data/"

echo "== 3/4 配置 FRONTEND_ORIGIN 并重启 AzappLogin =="
ssh "$SRV" "cd $REMOTE_LOGIN && \
  (grep -q '^FRONTEND_ORIGIN=' .env || echo 'FRONTEND_ORIGIN=https://azapplogin.azayu.top' >> .env) && \
  (grep -q '^COOKIE_SAME_SITE=' .env || echo 'COOKIE_SAME_SITE=none' >> .env) && \
  (grep -q '^COOKIE_SECURE=' .env || echo 'COOKIE_SECURE=true' >> .env) && \
  (pkill -f 'server-json.js' || true) && sleep 1 && \
  (nohup node server-json.js >> backend.log 2>&1 &)"

echo "== 4/4 验证 =="
sleep 3
curl -s -o /dev/null -w "azapplogin.azayu.top/api/auth/check   -> HTTP %{http_code}\n" https://azapplogin.azayu.top/api/auth/check
curl -s -o /dev/null -w "azmusic.azayu.top/                    -> HTTP %{http_code}\n" https://azmusic.azayu.top/
curl -s -o /dev/null -w "azmusic.azayu.top/api/azmusic/data    -> HTTP %{http_code}\n" https://azmusic.azayu.top/api/azmusic/data
echo "完成。若验证有 4xx/5xx,按上方路径确认后重试。"
