#!/usr/bin/env bash
# Renders assets/icon.svg to the PNG sizes the manifest uses. Needs Google Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
for size in 16 32 48 128; do
  printf '<html><body style="margin:0"><img src="%s" width="%s" height="%s"></body></html>' \
    "file://$PWD/assets/icon.svg" "$size" "$size" > "$tmp/icon.html"
  google-chrome --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 \
    --window-size="$size,$size" --screenshot="$PWD/public/icon/$size.png" "file://$tmp/icon.html" 2>/dev/null
done
