#!/usr/bin/env bash
# Renders the PWA icons in public/icons/ from the SVGs in this folder with headless Chrome.
# Usage (from the repo root): bash public/icons/src/render.sh   (needs google-chrome, or set CHROME=...)
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-google-chrome}"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
shot() { # <svg> <png> <size>
  printf '<!doctype html><html><head><style>html,body{margin:0}img{display:block;width:100vw;height:100vh}</style></head><body><img src="%s"></body></html>' "file://$PWD/$1" > "$tmp/page.html"
  "$CHROME" --headless --disable-gpu --hide-scrollbars --no-sandbox --force-device-scale-factor=1 \
    --allow-file-access-from-files --window-size="$3,$3" --screenshot="$PWD/../$2" "file://$tmp/page.html" >/dev/null 2>&1
  echo "public/icons/$2 ($3x$3)"
}
shot rocket.svg          icon-192.png          192
shot rocket.svg          icon-512.png          512
shot rocket.svg          apple-touch-icon.png  180
shot rocket.svg          favicon-32.png        32
shot rocket-maskable.svg icon-maskable-512.png 512
