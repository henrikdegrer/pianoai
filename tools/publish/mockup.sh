#!/bin/sh
# Copies the mockup to a folder, ready to become a private Claude page.
# On such a page every file has to lie beside index.html, so the listening code comes along
# and its address changes from ../listen/ to ./listen/.
#   tools/publish/mockup.sh <empty folder>
set -e
here=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$1/listen" "$1/sound"
cd "$here/docs/mockup"
cp index.html style.css app.js content.js draw.js learn.js library.js music.js player.js session.js sound.js year.js \
  abcjs-basic-min.js instrument-sans.woff2 icon.png "$1/"
cp sound/*.mp3 "$1/sound/"
cp ../listen/mic.js ../listen/detect.js "$1/listen/"
sed "s#import('\.\./listen/#import('./listen/#g" ui.js > "$1/ui.js"
grep -q "import('./listen/mic.js')" "$1/ui.js"
