#!/bin/bash
# land.sh: the centres of the working copy in a browser, on a screen that lies on its side and on one that stands; pictures in web/land.
export S=/tmp/claude-0/s/310474761129/scratchpad
cd "$S/web" || exit 1
mkdir -p "$S/webapp"
tar -C /home/user/Phone-themes --exclude=node_modules --exclude=android --exclude=ios -cf - src modules assets App.tsx package.json app.json | tar -xf - -C "$S/webapp" || exit 1
APP_DIR="$S/webapp" SMALL=1 nice -n 10 node buildp.mjs names.tsx outl/new.js && nice -n 10 node land.cjs "$@"
