#!/bin/bash
# allw.sh [pick] [units] [steps]: all widgets of the working copy in a browser; pictures in web/w/NN.png, what is cut off in web/w/cut.txt.
export S=/tmp/claude-0/s/310474761129/scratchpad
R=/home/user/Phone-themes
cd "$S/web" || exit 1
mkdir -p "$S/webapp" outw w
tar -C "$R" --exclude=node_modules --exclude=android --exclude=ios -cf - src modules assets App.tsx package.json app.json | tar -xf - -C "$S/webapp" || exit 1
bash "$S/allw/after.sh" "$S/webapp" || exit 1
cp outb/r300.woff2 outb/r400.woff2 outb/r500.woff2 outb/r600.woff2 outb/r700.woff2 outb/ion.ttf allw.html outw/
APP_DIR="$S/webapp" SMALL=1 node buildp.mjs allw.tsx outw/allw.js && node allw.cjs "$1" "$2" "$3"
