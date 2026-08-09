#!/usr/bin/env bash
# AZMUSIC 音频批量转码: FLAC -> MP3 320kbps (覆盖原 .bin, 删除 FLAC)
# 用法: bash /tmp/azmusic-transcode.sh [--limit N]
set -u

AUDIO_DIR="/disk/deploy/projects/azmusic/data/audio"
LOG="/tmp/azmusic-transcode.log"
LIMIT="${1:-0}"   # 0 = 全部

echo "=== $(date) 开始转码 (limit=${LIMIT}) ===" >> "$LOG"
count=0
for f in "$AUDIO_DIR"/*.bin; do
  [ -e "$f" ] || continue
  # 跳过已是 MP3 的文件(避免重复转码)
  if file -b "$f" | grep -qiE "MPEG ADTS|audio/mpeg|MP3"; then
    continue
  fi
  tmp="${f}.tmp.mp3"
  echo "$(date +%T) 转码: $f" >> "$LOG"
  if ffmpeg -y -hide_banner -loglevel error -i "$f" -codec:a libmp3lame -b:a 320k -ar 44100 -ac 2 "$tmp" 2>>"$LOG"; then
    mv -f "$tmp" "$f"
    echo "$(date +%T) OK: $f" >> "$LOG"
  else
    echo "$(date +%T) FAIL: $f" >> "$LOG"
    rm -f "$tmp"
  fi
  count=$((count + 1))
  if [ "$LIMIT" -gt 0 ] && [ "$count" -ge "$LIMIT" ]; then
    echo "=== $(date) 达到 limit=$LIMIT, 停止 ===" >> "$LOG"
    exit 0
  fi
done
echo "=== $(date) 完成, 处理 $count 个 ===" >> "$LOG"
