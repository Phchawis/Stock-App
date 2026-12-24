#!/bin/bash
# Rebuild public/sim/<reagent id>.webp from items.js.
#   tools/sim-images/build.sh           all items
#   tools/sim-images/build.sh 45,10     only these reagent ids
# Needs Google Chrome. Three.js is fetched into a temp folder, not the project.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; TMP="${SIM_TMP:-$(mktemp -d)}"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$TMP" "$ROOT/public/sim"
[ -d "$TMP/node_modules/three" ] || (cd "$TMP" && echo '{"private":true}' > package.json && npm i three@0 --silent --no-audit --no-fund)
NODE_PATH="$TMP/node_modules" "$ROOT/node_modules/.bin/esbuild" "$HERE/render.js" --bundle --format=iife --outfile="$TMP/out.js" --log-level=warning
echo '<!doctype html><meta charset="utf-8"><body><script src="out.js"></script>' > "$TMP/index.html"
if [ -n "$1" ]; then PARTS=("$1"); else PARTS=(0/3 1/3 2/3); fi
i=0
for p in "${PARTS[@]}"; do
  "$CHROME" --headless=new --no-first-run --user-data-dir="$TMP/profile$i" --use-angle=metal --timeout=90000 --dump-dom "file://$TMP/index.html#$p" > "$TMP/part$i.html" 2> "$TMP/part$i.log" &
  i=$((i + 1))
done
wait
node "$HERE/save.mjs" "$ROOT/public/sim" "$TMP"/part*.html
