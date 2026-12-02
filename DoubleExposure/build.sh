#!/usr/bin/env bash
# Compile src/ into dist/index.html. Pass --watch to rebuild on save.
set -euo pipefail
cd "$(dirname "$0")"
[ -x .tools/tweego ] || ./scripts/setup-tools.sh
export TWEEGO_PATH="$PWD/.tools/storyformats"
mkdir -p dist
WATCH=""
[ "${1:-}" = "--watch" ] && WATCH="--watch"
.tools/tweego $WATCH -o dist/index.html src
echo "Built dist/index.html"
