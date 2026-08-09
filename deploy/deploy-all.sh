#!/usr/bin/env bash
# ============================================================
# AZMUSIC 全量部署脚本(Windows Git Bash 下运行)
# 前置: 可 SSH 登录 192.168.101.69(Azapp 用户),已配免密或执行时输入密码
# 内容:
#   1) 前端 dist        -> /opt/azmusic/dist        (azmusic.azayu.top 站点根)
#   2) 数据后端 server.js -> /opt/azmusic/server/   (8004, CORS 白名单含 https://localhost)
#   3) AzappLogin clients.json -> /opt/AzappLogin/data/ (OAuth redirect_uri 含 https://localhost/oauth/callback)
# 用法: cd Azmusic && bash deploy/deploy-all.sh
# ============================================================
set -e

SRV="Azapp@192.168.101.69"
# ↓↓↓ 按服务器实际情况修改 ↓↓↓
REMOTE_WEB="/opt/azmusic/dist"        # azmusic.azayu.top 站点根(dist 内容所在)
REMOTE_AZMUSIC_SERVER="/opt/azmusic/server"  # azmusic 数据后端 8004 目录
REMOTE_LOGIN="/opt/AzappLogin"        # AzappLogin 项目目录
# ↑↑↑ 若服务用 systemd/pm2 管理,把"重启"步骤换成对应命令 ↑↑↑

cd "$(dirname "$0")/.."  # 回到 Azmusic 项目根

echo "== 1/3 部署前端 dist 到 $SRV:$REMOTE_WEB =="
scp -r dist/* "$SRV:$REMOTE_WEB/"

echo "== 2/3 部署数据后端 server.js(CORS 修复) 并重启 8004 =="
scp server/server.js "$SRV:$REMOTE_AZMUSIC_SERVER/"
ssh "$SRV" "cd $REMOTE_AZMUSIC_SERVER && (pkill -f 'node server.js' || true) && sleep 1 && (nohup node server.js >> backend.log 2>&1 &)"

echo "== 3/3 部署 AzappLogin clients.json(OAuth 回调修复) 并重启 =="
scp "$HOME/Documents/Kaifa_venue/Linux/Html/AzappLogin/data/clients.json" "$SRV:$REMOTE_LOGIN/data/"
# 登录地址必须指向公网域名 azapplogin.azayu.top(强制覆盖,而非仅追加),杜绝内网 IP/localhost
ssh "$SRV" "cd $REMOTE_LOGIN && \
  sed -i 's|^FRONTEND_ORIGIN=.*|FRONTEND_ORIGIN=https://azapplogin.azayu.top|' .env && \
  (grep -q '^FRONTEND_ORIGIN=' .env || echo 'FRONTEND_ORIGIN=https://azapplogin.azayu.top' >> .env) && \
  sed -i 's|^CORS_ORIGINS=.*|CORS_ORIGINS=https://azapplogin.azayu.top|' .env && \
  (grep -q '^CORS_ORIGINS=' .env || echo 'CORS_ORIGINS=https://azapplogin.azayu.top' >> .env) && \
  sed -i 's|^COOKIE_SAME_SITE=.*|COOKIE_SAME_SITE=none|' .env && \
  (grep -q '^COOKIE_SAME_SITE=' .env || echo 'COOKIE_SAME_SITE=none' >> .env) && \
  sed -i 's|^COOKIE_SECURE=.*|COOKIE_SECURE=true|' .env && \
  (grep -q '^COOKIE_SECURE=' .env || echo 'COOKIE_SECURE=true' >> .env) && \
  (pkill -f 'server-json.js' || true) && sleep 1 && \
  (nohup node server-json.js >> backend.log 2>&1 &)"

echo "== 4/4 验证 =="
sleep 3
curl -s -o /dev/null -w "azmusic.azayu.top                  -> HTTP %{http_code}\n" https://azmusic.azayu.top/
curl -s -o /dev/null -w "azmusicservice CORS(Origin localhost) -> HTTP %{http_code}\n" -H "Origin: https://localhost" https://azmusicservice.azayu.top/api/azmusic/data
echo "完成。"
