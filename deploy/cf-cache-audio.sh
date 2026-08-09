#!/usr/bin/env bash
# ============================================================
# 为 AZMUSIC 音频接口配置 Cloudflare 边缘缓存
# 用法(在你自己终端里, 不要在这里粘贴 Token):
#   export CLOUDFLARE_API_TOKEN="<你的 API Token>"
#   bash deploy/cf-cache-audio.sh
# Token 权限要求: Zone | Zone Read + Cache Rules | Edit
# ============================================================
set -euo pipefail

if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]]; then
  echo "错误: 请先设置环境变量 CLOUDFLARE_API_TOKEN" >&2
  exit 1
fi

ZONE_NAME="azayu.top"
API="https://api.cloudflare.com/client/v4"
TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

echo "== 1/4 查找 Zone: $ZONE_NAME =="
curl -s -X GET "$API/zones?name=$ZONE_NAME" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" > "$TMPDIR/zone.json"
ZONE_ID=$(python3 -c "
import sys, json
d = json.load(open('$TMPDIR/zone.json', encoding='utf-8'))
print(d['result'][0]['id'] if d.get('result') else '')
")
if [[ -z "$ZONE_ID" ]]; then
  echo "错误: 未找到 Zone 或 Token 无权限。API 返回:" >&2
  cat "$TMPDIR/zone.json" >&2
  exit 1
fi
echo "Zone ID: $ZONE_ID"

echo "== 2/4 读取现有 http_cache_rules 规则(避免覆盖已有规则) =="
curl -s -X GET "$API/zones/$ZONE_ID/rulesets/phases/http_cache_rules/entrypoint" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" > "$TMPDIR/ruleset.json"

NEW_RULE='{
  "action": "cache",
  "action_parameters": {
    "cache": true,
    "edge_ttl": {
      "mode": "override_origin",
      "default": 604800
    }
  },
  "expression": "(http.host eq \"azmusic.azayu.top\" and http.request.uri.path starts_with \"/api/azmusic/audio/\" and http.request.method eq \"GET\")",
  "description": "Cache AZMUSIC audio at edge",
  "enabled": true
}'

python3 - "$TMPDIR/ruleset.json" "$NEW_RULE" <<'PYEOF'
import sys, json
path, new_rule_raw = sys.argv[1], sys.argv[2]
new_rule = json.loads(new_rule_raw)
with open(path, encoding='utf-8') as f:
    d = json.load(f)
existing = []
if d.get('success') and d.get('result') and d['result'].get('rules'):
    existing = [r for r in d['result']['rules'] if r.get('description') != new_rule['description']]
rules = existing + [new_rule]
merged = {"rules": rules}
with open(path + '.merged', 'w', encoding='utf-8') as f:
    json.dump(merged, f, ensure_ascii=False, indent=2)
print(f"合并完成: 已有规则 {len(existing)} 条 + 新增 1 条")
PYEOF

echo "== 3/4 上传合并后的规则 =="
curl -s -X PUT "$API/zones/$ZONE_ID/rulesets/phases/http_cache_rules/entrypoint" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  --data @"$TMPDIR/ruleset.json.merged" > "$TMPDIR/put.json"
python3 -c "
import sys, json
d = json.load(open('$TMPDIR/put.json', encoding='utf-8'))
print('API success:', d.get('success'))
if not d.get('success'):
    print('错误信息:', json.dumps(d.get('errors'), ensure_ascii=False))
else:
    for r in d['result'].get('rules', []):
        print('规则:', r.get('description'), '| enabled:', r.get('enabled'))
"

echo "== 4/4 验证: 连续请求音频接口, 观察 cf-cache-status =="
ID=$(curl -s http://localhost:3006/api/azmusic/data --max-time 10 \
  | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['albums'][0]['tracks'][0]['fileId'])" 2>/dev/null || true)
if [[ -z "$ID" ]]; then
  echo "(跳过验证: 未能取到音频 ID)"
else
  URL="https://azmusic.azayu.top/api/azmusic/audio/$ID"
  echo "第 1 次请求(应回源, MISS 或 DYNAMIC):"
  curl -sk -o /dev/null -D - -H "Range: bytes=0-0" "$URL" --max-time 60 | grep -iE "^HTTP/|cf-cache-status|age:" || true
  sleep 1
  echo "第 2 次请求(应命中缓存, HIT):"
  curl -sk -o /dev/null -D - -H "Range: bytes=0-0" "$URL" --max-time 60 | grep -iE "^HTTP/|cf-cache-status|age:" || true
fi
echo "完成。"
