#!/bin/bash
# Chụp trang bằng Edge ẩn: scripts/shot.sh <url> <tệp.png> [rộng,cao]
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
P="${TMPDIR:-/tmp}/edge-shot-$RANDOM"
"$EDGE" --headless=new --user-data-dir="$(cygpath -w "$P")" --no-first-run --enable-unsafe-swiftshader --use-angle=swiftshader --hide-scrollbars --force-device-scale-factor=1 --window-size="${3:-1390,860}" --virtual-time-budget=${4:-9000} --screenshot="$(cygpath -w "$2")" "$1" >/dev/null 2>&1
rm -rf "$P"; ls -la "$2"
