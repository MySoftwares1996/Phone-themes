# New clock and date styles (preview sent 31 Dec, 8:35 am IST; waits for the owner's yes)

16 faces, 6 looks (glass, colour, fade, outline, neon, two colours), 6 date styles (line, big day, calendar leaf, glass chip, beside the clock, small as in iOS 27).
Every face is outlines drawn with react-native-svg, so there is no font to install and it can go by air update.

- `faces.py <out.json>` makes the outlines out of free letters (SIL Open Font License) from github.com/google/fonts, each saved as `ttf/<name>.ttf` beside its folder: figtree, nunito, antonio, fraunces, unbounded, bigshouldersstencil (stencil), alfaslabone (alfa), bagelfatone (bagel), limelight, monoton, tiltneon, doto, shrikhand, caveatbrush (caveat), baloo2 (baloo), balootammudu2 (tammudu). Needs `fonttools` and `skia-pathops`. When it goes into the app, the licence's note goes with it.
- `Face.tsx.txt` draws them; `facesheet.tsx.txt` and `sheet.cjs` made the preview picture.
- A clock style chosen before must turn into the nearest new one.
