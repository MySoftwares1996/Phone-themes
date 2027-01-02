# The Phone app, drawn in a browser

Every page of the Phone app as it stands in the code (`src/dialer`), with made-up people, calls and faces: nobody in it is real. It
shows a change in about ten seconds, with no phone: for previews ("Preview first") and for looking at one's own work.

`screens-1.webp` and `screens-2.webp` are the two pictures the owner got on 2 January, before and after the yes to the iOS 27 look.

```bash
bash pending/preview/phone-app/setup.sh $S/web     # once; $S: a folder outside the project, and `npm ci` was run in the project
cd $S/web
SMALL=1 node buildp.mjs dialp.tsx outdial/new.js   # again after every change of the code
MODE=light,dark SCALE=2 node dialp.cjs new recents,contact,cActive   # pictures: outdial/new/<case>-<light|dark>.png
python3 phones.py preview.png 4 recents-light="Calls" cActive-light="In a call"   # one picture for the owner, 4 in a row
python3 dialsheet.py look.png new light 8 recents contact cActive                 # a plain sheet for looking at many
```

- The cases, and what is tapped to get there, are in `dialcases-new.cjs`. Sizes: 359 x 789 like the owner's phone; `w…` on its side, `l…` a
  very small one, `b…` with "Larger buttons".
- `APP_DIR=<another copy of the project>` draws older or unfinished code, so that before and after can stand side by side.
- It knows no Android: real blur, the flight into the pill, letters of another font and the keyboard look different on a phone. Once it
  hid a fault for that reason: `react-native-svg` on Android fades a picture by the brightness of a mask alone, a browser by its
  transparency too.
