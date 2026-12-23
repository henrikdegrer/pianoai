#!/bin/sh
# Copies the video test to a folder, ready to become a private Claude page.
# On such a page every file has to lie beside index.html, so the files it shares with the listening
# test come along. The page's own security rule is left out, because Claude adds its own.
#   tools/publish/video.sh <empty folder>
set -e
here=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$1/listen"
cp "$here"/docs/video/app.js "$here"/docs/video/style.css "$1"/
cp "$here"/docs/listen/detect.js "$here"/docs/listen/style.css "$1"/listen/
grep -v 'http-equiv="Content-Security-Policy"' "$here"/docs/video/index.html | sed 's#\.\./listen/#listen/#g' > "$1"/index.html
sed "s#'\.\./listen/#'./listen/#g" "$here"/docs/video/clip.js > "$1"/clip.js
grep -q "'./listen/detect.js'" "$1"/clip.js
