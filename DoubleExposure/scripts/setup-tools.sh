#!/usr/bin/env bash
# Downloads Tweego and SugarCube 2.37.3 into ./.tools (gitignored).
set -euo pipefail
cd "$(dirname "$0")/.."
TOOLS=.tools
TWEEGO_VER=2.1.1
SC_VER=2.37.3
case "$(uname -s)-$(uname -m)" in
	Linux-x86_64)  PLATFORM=linux-x64 ;;
	Darwin-*)      PLATFORM=macos-x64 ;;
	*) echo "Unsupported platform: $(uname -s)-$(uname -m)"; exit 1 ;;
esac
mkdir -p "$TOOLS/storyformats"
tmp=$(mktemp -d)
curl -sSL -o "$tmp/tweego.zip" "https://github.com/tmedwards/tweego/releases/download/v$TWEEGO_VER/tweego-$TWEEGO_VER-$PLATFORM.zip"
unzip -o -q "$tmp/tweego.zip" -d "$tmp/tweego"
cp "$tmp/tweego/tweego" "$TOOLS/tweego" && chmod +x "$TOOLS/tweego"
curl -sSL -o "$tmp/sc.zip" "https://github.com/tmedwards/sugarcube-2/releases/download/v$SC_VER/sugarcube-$SC_VER-for-twine-2.1-local.zip"
rm -rf "$TOOLS/storyformats/sugarcube-2"
unzip -o -q "$tmp/sc.zip" -d "$TOOLS/storyformats"
rm -rf "$tmp"
echo "Tools ready: $("$TOOLS/tweego" --version 2>&1 | head -1), SugarCube $SC_VER"
