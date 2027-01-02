#!/bin/bash
# setup.sh <folder outside the project>: gets the drawing tool ready there (once, about half a minute). REPO: the project, if it is not in /home/user/Phone-themes.
set -e
here=$(cd "$(dirname "$0")" && pwd); to=${1:?a folder outside the project}; export REPO=${REPO:-$(cd "$here/../../.." && pwd)}
mkdir -p "$to/shim" "$to/outdial"; cd "$here"
# They carry .txt here so that the project's own checks leave them alone.
for f in *.txt shim/*.txt; do cp "$f" "$to/${f%.txt}"; done; cp *.cjs *.py package.json "$to/"; cp app.html "$to/outdial/"
cd "$to"; npm i --no-audit --no-fund --silent
for w in 300 400 500 600 700; do cp node_modules/@fontsource/roboto/files/roboto-latin-$w-normal.woff2 outdial/r$w.woff2; done
cp "$(find "$REPO/node_modules/@expo/vector-icons" -name Ionicons.ttf | head -1)" outdial/ion.ttf
echo "ready: cd $to"
