#!/bin/sh
# Builds the README pictures into ../docs/images with headless Chrome (Windows paths; adjust CHROME elsewhere).
set -e
cd "$(dirname "$0")"
npx rollup -c rollup.render.config.js
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
PAGE="file:///$(cd render && pwd -W 2>/dev/null || pwd)/index.html"
mkdir -p ../docs/images
for scene in letters corrections function emoji settings; do
  size=900,900; [ "$scene" = settings ] && size=1600,900
  "$CHROME" --headless=new --disable-gpu --allow-file-access-from-files --hide-scrollbars --force-device-scale-factor=1 \
    --user-data-dir="${TMPDIR:-/tmp}/dw-render-profile" --window-size=$size --virtual-time-budget=3000 \
    --screenshot="$(pwd)/../docs/images/$scene.png" "$PAGE#$scene" 2>/dev/null
done
