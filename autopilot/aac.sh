#!/usr/bin/env bash
# Linux Chrome writes Opus sound; Facebook and older phones prefer AAC. Re-pack the sound only (video is copied, no quality loss).
set -e
find "${1:-out}" -name '*.mp4' -print0 | while IFS= read -r -d '' f; do
  a=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$f" </dev/null || true)
  if [ -n "$a" ] && [ "$a" != "aac" ]; then
    ffmpeg -nostdin -v error -y -i "$f" -map 0 -c:v copy -c:a aac -b:a 160k -movflags +faststart "${f%.mp4}.aac.mp4"
    mv "${f%.mp4}.aac.mp4" "$f"; echo "AAC: $f"
  fi
done
