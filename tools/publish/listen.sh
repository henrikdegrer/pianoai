#!/bin/sh
# Copies the listening test to a folder, ready to publish as a private Claude page.
# The page's own security rule is left out there, because Claude adds its own.
#   tools/publish/listen.sh <folder>
set -e
here=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$1"
cp "$here"/docs/listen/app.js "$here"/docs/listen/detect.js "$here"/docs/listen/mic.js "$here"/docs/listen/style.css "$1"/
grep -v 'http-equiv="Content-Security-Policy"' "$here"/docs/listen/index.html > "$1"/index.html
