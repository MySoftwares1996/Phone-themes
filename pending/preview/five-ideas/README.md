# Five ideas (the owner's yes on 31 Dec: 1, 2 and 4 went out by air; 3 and 5 are in the APK of 31 Dec, afternoon)

1. **Copy code**: a notification with a one-time code opens by itself with the button "Copy 482913", then "Copied". JavaScript only: `copyText` is there already, the code is read out of the text as in `ControlCenterClassifier.kt`.
2. **Undo after Clear**: for 5 seconds the button in the bottom row says Undo, with the seconds in a ring. The notifications are taken off the phone only after that (and at once when the panel closes). JavaScript only.
3. **Extra dim**: darker than the phone's lowest brightness, as a button of the Control Center or by itself in a dark room (`AutoLight.kt`): a black window of the service over everything. Native.
4. **Clock colour from the wallpaper**: a first choice "Wallpaper" among the colours of the clock. The hue of the wallpaper's second colour (`colors[1]` in `wallpapers.ts`), light: 86 % and 74 %. JavaScript only; the colour of an own photo has to be read natively.
5. **Low battery in the pill**: red at 20 % and 10 %, small; a tap opens the card with "Battery Saver" and "Not now". Native.
