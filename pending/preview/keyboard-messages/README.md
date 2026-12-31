# A keyboard and a Messages app of the theme's own (previews as films, 31 Dec; the owner's yes the same day, in the code since: `pending/README.md`)

The owner, 31 Dec: "Also implement the keyboard in the theme itself. Once user enable it should set this as a default keyboard for entire mobile. This keyboard should looks like a iphone 18 pro max iOS 27 styles should follow. You should implement same effects,
features and ui and ux same iphone 18 pro max iOS 27 styles. First give the preview with live video preview only." And: "I need to create a new message app, it should also same follow the keyboard rules." So nothing of either is in the app before the yes, and both need an APK.

The films' source: `*.txt` here (without the ending in a folder `page/` with the icon and letter fonts; `node film.cjs film-kb out.mp4`, `film-msg`; `torn.py` finds pictures that were made too soon).

**Keyboard** (an `InputMethodService` of our own, drawn in Kotlin, as the page of a keyboard has to be there at once in every app):
- One switch: with the theme's Accessibility on, Android 13 and later let the app switch its own keyboard on and choose it (`SoftKeyboardController.setInputMethodEnabled`, `switchToInputMethod`); else two taps on Android's pages.
- In the film: glass, letters that grow, three guesses, grey words taken with space, mended mistakes, slide to type, space as a touchpad, held letters, numbers with ₹, emoji, speaking (the phone's own speech service), languages and one hand under the smile, light and dark.
- To say to the owner: some bank apps and the phone's PIN page keep their own keyboard; the emoji pictures are Android's; guesses are learnt on the phone and nothing typed leaves it; word lists for Telugu and Hindi are the largest part of the work.
**Messages** (the phone's SMS role):
- In the film: Android's question, list with favourites, Copy code, sorting, swipe, chat with effects, hearts, the + button, send later, search, dark.
- To say to the owner: SMS and picture messages only. Blue iMessage and Google's RCS chats are closed to other apps; chats of that kind in Google Messages stay there. Hearts and effects show on this phone only. An installed APK may need "Allow restricted settings" once (Android 15 and later).
