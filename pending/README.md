# Parked native changes

Native changes need a new APK (they change the runtime fingerprint). Until the owner approves a build they are kept here as
patches: `git apply pending/<name>.patch`, then delete the file.

The owner, 31 Dec: "If any apk is required include next build itself." The APK is still started only when the owner says so.

**Parked for the next APK: `status-bar-clear.patch`** (the owner, 2 Jan: "Status bar color is not matching with wallpaper as well any app with realistic way. This is the mostly important fix it as priority basis."):

- **No gleam** (`StatusStripView`): the bar drew a white shine over everything it lay on, 15% at its top edge, to nothing at its foot. On a dark wallpaper or a dark app that was a lighter band. Now it is clear glass: what is behind it, as it is.
- **See-through on the home screen at once** (`OwnScreens.keepsBarAway`, `hidesBar`, `StatusStrip.ownCame`, `focused`, `choose`): after Home the bar stayed solid six seconds, a copy of the home screen's top ten times a second that lags behind a page swipe (GitHub's phone, both APKs: "solid over MainActivity", then "clear" 6.0 s later, each time). It waited for Android's word that the home screen has the say over Android's bar, and that word was lost when it came before the bar was told of home, and never comes when Home is pressed on the home screen (Android pauses and resumes it, and nothing changes). Now the bar also looks for itself: the home screen has the focus and Android's bar is away on it. The log tells which it was ("came with the focus, Android's bar away", "has the say", "has the focus, and Android's bar is away on it").
- **Over other apps it follows what moves under it** (`StatusStrip.onEvent`, `again`): a picture of the app's top every 0.4 s while it scrolls (Android gives three a second at most), one more where it rests, and every 2.5 s for a while after anything happened (a page that loads). The words keep their colour until the page rests, so they do not turn to and fro.
- On GitHub's phone with the patch (2 Jan): the light band is gone (the top left of the bar 47 against the wallpaper's 50 under it; today's APK 148). Both random tests of the bar pass. The six seconds were still there after the first try: Android never told the home screen that it had the say ("said null" in every log line). With the second try (the bar looks for itself) it is clear 0.96 s after Home, pressed on the home screen or from an app (run 53339780597, checks U4 to U7). Why the word never came: the home screen is there before the launcher's watcher is, so it was never "started" for it, and only that step listened for Android's word and for the screen's focus, until the screen went behind an app and came back. Now a screen is also followed as it comes to the front (once only). With that (run 53341984948): "said true", clear 0.96 s after Home both ways, no band; the random tests 123 and 127 steps with the bar right every time. Once the Control Center stayed open after it was pulled down and at once swiped up, and one Back did not close it (the same step stayed open once with the first try too): being looked into with `t_centreup.py` on today's APK and on this one.
- Compiled here (`:launcher-kit:compileReleaseKotlin`); the fingerprint of the tree stays that of the APK of 1 Jan, 9:26 pm.

**Parked for the next APK: `share-backup.patch`** (dialer): "Share backup…" on Settings → Backup and Restore sends the backup file to another app (Save to Drive, WhatsApp, Gmail…) through the dialer's file provider (`cache/exports`). The row stays hidden until an APK has `shareBackup`. Compiled in a test build on 2 Jan; not tried on a phone.

Google Drive connect was dropped (the owner, 2 Jan: "I don't want this process", the Google Cloud setup). Instead, by air update: automatic backups into a folder the person picks once (`src/support/autoBackup.ts`, `backupFolder.ts`, `hooks/useAutoBackup.ts`), and a row about Android's own Google backup, which the APK of 1 Jan already allows (`allowBackup` true; `dialer_full_backup.xml` and `dialer_data_extraction.xml` leave out recordings, logs and two dialer files).

**Sent by air on 2 Jan, 1:07 pm (IST): the Phone app in the look of the newest iPhone (iOS 27)** (run 53266897370, commit 2f1141d; the owner: "Also redesign this All Dialer app into the Iphone 19 pro max IOS 27 model", then, after the picture of the first twelve screens: "Once coding is completed start air update"). Reaches the APK of 1 Jan, 9:26 pm only (fingerprint f5847483). JavaScript only; computer checks only, as the owner wished: not tried on a phone. All of it is in `src/dialer`:

- **Colours and shapes** (`theme.ts`, `components/ui.tsx`, `glass.tsx`, `Icon.tsx`): a white page (black by night), cards with a corner of 26, full signs, glass that blurs what lies behind it (`Page` and `Floating`, over `design/Frost`; plain while the phone saves power).
- **Calls** (`screens/Recents.tsx`, `Favourites.tsx`): favourites as posters over the calls ("Unified"); "Classic" gives each a page of its own (Settings, Calls, or the filter: `calls_view`). A tap on a call opens that person, the round button calls; the other way round with "Tap a call to call back" (`row_calls`). Edit chooses several. A blue dot and a number on the bar for missed calls not seen yet (`missed_seen`).
- **Search** (`screens/Search.tsx`) for people and calls at once, its field at the foot, from the round button beside the bar.
- **A person's page** with the picture as a poster that fades into the page. The fade is a mask in greys: Android's `react-native-svg` goes by brightness alone and would not see a white that gets thinner.
- **The call** (`incall/`): time over the name, a round picture, six glass buttons three in a row on every phone (the owner's picture of 2 Jan, 11:44 am, showed them two in a row with "Larger buttons"): Speaker, the one wanted just now (Record, Resume, Merge, People or Swap), Mute, More, End, Keypad. Add Call, Hold, Swap Calls and the note are behind More. The sizes are in `logic/callSizes.ts`. `call-face` and `call-line` are still there for the flight into the pill.
- Settings are behind the gear (no page of their own on the bar), and so is the speed dial (Settings, Calls).

**Sent by air on 2 Jan, 8:37 am (IST)** (the owner: "Start air update"; run 53239632992, commit f9bc578; reaches the APK of 1 Jan, 9:26 pm only):

- **The day and its date in one line above "Notification Center"** (the owner, 2 Jan, 8:25 am: "Add the date and day name above notification center line. / Preview first, / Direct implementation without testing.", then "2": taken as look 2 of the picture of 31 Dec, no clock but one small line with the day). `Today` in `src/controlcenter/Now.tsx`: "Saturday 2 January", in the phone's own language, turning at midnight; an open stack has the page to itself. JavaScript only. Computer checks only, as the owner wished: not tried on a phone.

**The APK of 1 Jan, 9:26 pm (IST)**: run 53160908804, artifact 18410821204 (kept until 31 Jan), commit 6fe573e, fingerprint f584748346791bc0b3cf5889fff1ba2fd3b5b625 (once the owner has installed it, air updates from this code reach that APK only; the one before has 79c6578e). The owner, ~9:11 pm, in the middle of the tests: "Pause the testing. Start apk build." In it are the six mends that had waited for an APK. They compiled together in a test build of the same evening; **none of them was tried on a phone**, as the tests were paused before that build was fitted:

- **Split View out of the recent apps** (`AppWindows.asked`; found in the tests of 1 Jan, evening: "split screen refused every way"). Android opens an app beside another one only when a page asks for it, never for a service (`ActivityStarter`: "Launch adjacent ignored due to missing source activity", Android 12L to 17); the theme asked from its service, so the second app came as a whole. Now the home screen asks, which lies behind everything. The way kept from before (`split`) is looked for anew (`splitWay`). A page of a helper app did it with the same two apps on a virtual phone, and the same call from a service or a shell did not.
- Two faults of the quick switches (`QuickTap`; tests of 1 Jan, evening, on stock Android 15). **A question that a switch asks stays** ("Start recording?" of Screen record, the Wi-Fi and Cast boxes): it comes in a window of its own as large as the screen, was taken for Android's panel and closed again with Back at the third time of asking (`panels`: the windows that were there when the switch was pressed are the panel, later ones are not; while such a question stands, the page's own second way after 6 s opens nothing over it: `asking`). ColorOS's recorder asks nothing, so the owner's phone was not touched by it. **A switch that the phone never answered says so** (`goesOn`): where the phone's own panel has no such switch and answers slowly, the press was given up after 8 s without a word. The virtual phone needs more than those 8 s for a step: `patience` counts here too.
- **The volume never runs away by itself** (`VolumeKeys`; tests of 1 Jan, evening). Android waits half a second for the theme's answer to a volume key, then gives the key to the app in front as well. On the slow virtual phone the answer came later than that: Android had the key's beginning, the theme swallowed its end, and Android pressed the key again and again (16 times a second for four minutes, until another key came): the volume ran down to nothing, its own bar stood beside the theme's. On a fast phone this needs a hang of half a second at the very moment of the press; the same would run the volume up to the loudest. Now a key that is answered for too late stays Android's, one answered for late has its end given on too, and the answer goes out before the bar is made.
- **The black pill answers over the recent apps** (`RecentApps.beside`; tests of calls on 1 Jan, evening). The list lies over the strips at the top edge that hear the finger on the pill, so a tap on it, with a call in it, closed the list like any tap beside the cards. Now it opens the pill's card, as anywhere else.
- **The bar's words over a dark sheet stay white** (`StatusStrip.lay`; tests of 1 Jan, evening). In the editor of the lock screen the time and the battery turned dark for a while on the dark wallpaper (log: "Bar: MainActivity asks for white words over #F6F4F8", the colour of the settings page behind). Since Android 14 `PixelCopy` only notes the wish and comes back at once (`RenderProxy::copySurfaceInto` posts it); the picture of the sheet was not waited for, so the page behind it was judged when the phone was busy. Now it waits for up to 0.7 s on its own thread, and looks again later where nothing came.
- **After a call there is what was there before it** (`AndroidManifest.xml` of the phone app; tests of 1 Jan, 8:35 pm). The call page had the same task as the phone app. Was that used earlier, the call page lay on top of its page, and "Close" after a call, or Back where the page does not fly into the pill (movements off, power saving), left the phone app there and not the home screen or the app that the call came over. Now it has a task of its own (`${applicationId}.call`), as in Android's own phone app; left, it goes to whatever lies under it.

Its JavaScript part (in this APK, not sent by air before):

- **Wallpaper page**: the heading "Lock and home screen" lay half under the switch above it; "Blur on home screen" showed a black page until the blurred picture was there. Both seen on a virtual phone, mended, not seen again yet (`wall.py mended`).
- **A long list of choices says that it goes on** (`choice.tsx`, `fit`): with more answers than the sheet has room for it could end exactly between two of them (Focus, Work, Wallpaper: the eleventh, "Glacier", was below the edge without a sign), and the one in use could be below the edge too. Now the list ends in the middle of an answer, and the one in use is in view. Tried on the computer only.

**Tests paused on 1 Jan, 9:11 pm (IST), by the owner; on 2 Jan all open ones were put into `testing/STATUS.md`, to go on from another account** (the prompt for it: `testing/CONTINUE.md`). First of all the six mends above (`t_phone.py flight` and `overlist`, `t_rec.py setup split`, `cc2.py mine scan record volume`, `t_new.py edit2`).

**The APK of 1 Jan, 6:30 pm (IST)**: run 53141724366, artifact 18402574729, commit 1454f2a, fingerprint 79c6578e3e1377b53b67d37a0d718bba98fb0aad (once the owner has installed it, air updates from this code reach that APK only; the one before had daa46635); the owner, ~6:25 pm, after the 14 lock screen tests and the 13 tests of phone and calls had passed: "Both Completed start the apk build". In it is what was `calls.patch`, found by the tests of calls and recent apps on the virtual phones (a build with that patch passed them), and the first point below, which compiles in the build for the first time and was not tried on a phone.

- **The theme's lock screen comes by itself when its service begins on a locked phone** (`LockScreenActivity.begun`): after a restart, or when Android had ended the app under the lock screen, the phone's own lock screen stayed until the screen went off and on once more. Not right after a PIN was typed (`isDeviceLocked`).

- **On vibrate or silent the lock screen no longer comes over a call that rings** (`LockScreenActivity.rings`, `NotificationCenterService.ownCallLeft` and `callRings`, `OwnScreens.callSeen`). The lock screen knew of a call that rings only by the sound (`AudioManager.MODE_RINGTONE`), and Android does not set that when nothing is to be heard: the theme's lock screen was put back over the page with Answer and Decline, and the call stood only in the pill. Now the notification of the call says it. A call whose page was left while it rings is in the pill of the theme's lock screen, and the phone's own does not show. The charging ring, the charging clock and the time limits of apps keep out of a silent call too (`inCall`).
- **Answer, End and all else of a call wait for nobody** (`DialerModule.inCall`): all functions of all modules stand in one line (`expo.modules.AsyncFunctionQueue`); what a call needs goes straight to the main thread.
- **An order to close the call page that comes late never closes it under a new call** (`InCallActivity.finishIfOpen`).
- **Long reading has a line of its own** (`LauncherKitModule.reading`): the app's log, the list of apps, their icons, Screen time, pictures of widgets.
- **All of the app no longer waits for the phone's state** (`ControlCenterModule.soon`, `torchLit`; `StatusReadings.news`): `getState` asks Android some 35 things on the JavaScript thread, sound and signal among them. While a call rang aloud on the slow virtual phone those two did not answer for minutes, the lock screen asked every 3 s for the sake of its torch button, and the slide to answer was never carried out (thread traces: `getRingerMode`, `getSignalStrength`). Now it is asked on a thread of its own and waited for 0.2 s at the most, then what was known last counts; the torch is known without asking. The change of the SIM for data is looked for off the main thread too.
- **A card of the recent apps pulled in one quick go counts** (`RecentsView`, `ACTION_MOVE`): where a busy phone tells of the whole way in one step, all of it was taken for the way a finger has to go first, and a locked card pulled down stayed locked.

Its JavaScript part (in this APK, not sent by air before): `src/phoneRecents.ts` is gone. Until the APK of 30 Dec had `RecentApps.lookAgain` it covered the phone's own list of recent apps, and waited by reading the app's log, up to twelve times on each way out of the home screen. Everything else stood in line behind that: on the slow virtual phone a slide to answer was carried out after three minutes. It also took the theme's own Phone and Messages (`launcherkit.dialer`, `launcherkit.messages`) for the phone's list. No other code may read the log but the problem report (`tests/nativeModule.test.ts`).
Icons are read two at a time (`src/iconLine.ts`): after a start a hundred of them stood in the same line, and a call waited for the last one.
What lies under a call's page asks the phone for nothing meanwhile (`callCovers`: the lock screen's torch, the earphones, the Control Center). An answered call says "Connecting…" until it is connected (`answerCall`), for 15 s at the most; then it can be answered once more.

**The APK of 1 Jan, 1:45 pm (IST)**: run 53110505134, artifact 18389932682 (kept until 31 Jan), fingerprint daa46635371da45d46811a388e455d600656e64a, from commit 2251fb6 (the owner: "Once complete coding start the apk build with including of all pending items as of now."): what was `film-1229.patch` (the owner's film of 1 Jan, 12:29 pm; the rest of that film's faults went out by air), and all that went out by air before. Kotlin compiles, the computer checks are green. On the owner's phone (their words, 1 Jan, ~2:30 pm) all six new things and the three recent apps fixes work ("Also worked all"); the screen recorder and auto brightness are "mostly working", and what still fails is not told yet.

- **Home from a call only once** (`CallFlight.flies`, `AT_ONCE`): the phone had closed the call screen in its own way, and then the theme's card flew into the pill after it; out of the recent apps a dark, empty one did. Later than 240 ms after the call screen has gone nothing flies any more.
- **The call screen's picture keeps its present colours** (`CallFlight.ANEW`): that picture was made once, 1.3 s after the page came; the sky had gone on since, and jumped from purple to blue under the finger. Now it is made anew every 5 s while the page is in front and the screen is on.
- **No old number on the home screen** (`RecentApps.goesOn`): the battery widget said the old per cent for a moment while the kept picture lay there. The picture is made anew with another per cent and another minute.
- **A reminder that sounds like an alarm says whose it is** (`Ringing.reminds`): the pill said "An alarm is ringing" with the clock's icon though a to-do app was heard. Its icon, words and buttons now; Stop takes its notification away, which ends the sound.
- **The next wallpaper in a call of the theme's own Phone app** (`HomeWallpaper.ownCall`): what is still due is hung then too.

**Lock screen tests of 1 Jan, 3 pm (the owner: "go testing for Lock screen (14)")**: all passed on two virtual phones with the build of 12:40 pm (notifications, music with Pause and Next, emergency card, a second lock screen, own photo with move and zoom, the whole editor with Cancel). One fault found, sent by air (run 53123005796, the owner: "Send air update"): on the small clock the editor's name "Clock" broke in two and hid the time. Not seen on a phone yet. A light box over the clock in test pictures is Android's own mark for a part chosen by a keyboard: it comes after `input text`, never by a finger.

**Sent by air on 1 Jan: the Sound page with glass knobs** (`VolumeStage.tsx`; `preview/volume-iphone`, look 3, the owner: "Not like this, I need the Iphone IOS 27 Model bars", then "3 Glass knobs"): a slider on its side for each sound in one pane of clear glass; held, the knob turns from white into a drop of clear glass. It took the place of the Mixer ("4. Mixer is fine"), which had gone out by air some minutes before. Four sounds, as in the preview; its switch "Alarm bar too" was off and is not built.

Before: `recents-taps.patch` went into the APK of 1 Jan (second one of that day), with the three-button key in the Taskbar window, a group of messages that stays when its first one is cleared, and no time in the pill while the recorder counts down.

- **Three-button bar** (`RecentsView.Owner.beside`, `HomeEdge.onKey`): the theme's list lies over the phone's square button too, so its second tap counted as one beside the cards and led home. Now it is that button: once more leads back to the app.
- **No strip of the phone's own list at the top** (`RecentApps.closesGap`): the bar's place is left see-through for a moment, and when the phone's own list stood below already, a strip of it was seen there.
- **The picture of an app that was tapped goes as soon as the app is there** (`RecentApps.sees`): Android doesn't always tell that an app is in front again which was only covered by the phone's own list; the picture then lay over it for 1.3 s or more and took no touch.

**The APK of 1 Jan, 9:47 am (IST)**: run 53086153059, artifact 18380812467 (kept until 31 Jan), fingerprint c9d89d6c4065205c5a615e8c3e728ac2bce0f65d, from commit a43103c; the owner, 9:25 am: "In the same apk you include all current pending items." (the owner said yes to it at 8:42, and at 9:20: "Once auto-brightness is completed, update should received on animmedialy to phone."). Kotlin compiles, `scripts/check.sh` is green; nothing of it was tried on a phone unless it says so.

- **Auto brightness calm in the same light** (`LightSense.kt`, `AutoLight.kt`; the owner, 1 Jan: "it is automatically reducing and increase even I am in the same light, this major issue fix this"). It went by each reading, forgot where it stood with every screen off, and its own light, a hand over the sensor or a cloud moved it. Now there is a band around the light it was set for (a quarter brighter, a half darker, on a logarithmic scale) in which nothing moves; what leaves the band must hold for 0.3 s (sun) to 10 s (a little darker) first; what is set lasts over a screen off; steps one cannot see are left out, the rest goes softly. Made-up days on the computer: same room 200 to 65 lux, the screen's own white page, a hand for 3 s, clouds, a flickering lamp, out of a pocket: no move. Room to sun 0.6 s, sun to room 4.8 s, lamp off 4.4 s.
- **Calls missed** (the owner, 1 Jan: "In the notification center I have observed missed call, but that is not showing in dialer app recent"): what was seen was the morning's list of calls of the day before, without a time; and Recents folded a missed call under a later one of the same person. Now it says when ("yesterday, 8:12 pm"), opens Recents with the missed calls alone (tab 6), goes when one calls back or has talked since, and wears the Phone app's icon and name everywhere (`OwnApps.ofChannel`); "Missed call" goes too when called back or when Recents has been looked at (`missedSeen`). `tests/dialer/manyCalls.test.ts`: 24 made-up call logs of 1000 calls.
- **Screen record on ColorOS** (`PhoneRecorder.byDoor`; the owner, 1 Jan: "Recorder issues present from many days fix this first."): ColorOS's recorder is started by its own page (`com.oplus.screenrecorder/.MainActivity`), which begins at once (known from others' measurements on ColorOS 17); then by its quick switch as before. Where neither helps, the problem report names the recorder's parts. Not tried: no virtual phone has ColorOS's recorder.
- **The home picture as the phone's wallpaper** (`HomeWallpaper.atHome`; film of 1 Jan): another of the chosen photos was seen for up to a second on each way home. It was hung only 2.5 s after the screen went off, and not at all when woken sooner. What is still due is now made up for on the still home screen.
- **Keyboard: hold a letter for its symbol** (`Layouts.SIGNS`, `KeysView.openMore`; `preview/key-symbols`, look 1; the owner, 1 Jan: "I need press and hold to symbol", then "Ho with hold a key as per Preview"): A to L and Z to M have a small sign in their corner as the top row has its numbers; held and let go, the sign is written, a slide gives the others of its kind and the letter's accents. A switch of its own in Settings, Keyboard.
- **"Ring" stays "Ring" with Do not disturb on** (`phoneState.ts`, JavaScript; film of 1 Jan): Android tells every app that the phone is silent then.
- **Film of 1 Jan, the call screen** (`CallFlight.kt`, `InCall.tsx`, `Sky.tsx`, `dialer_call_sky.xml`): out of the pill the page came with the time it had had, and the caller's face stood double. The picture kept of it has no time in it now (`LINE`), the page under it is there at once (`Appear still`), and the sky goes on in its colour. Pushed up by a finger the phone kept to itself it was empty and dark for 0.2 s: a picture taken 1.3 s after the page came lies there now (`CallFlight.known`). A call just placed began with an empty dark page for 0.5 s: the sky is the window's own background. After "Close" an empty coloured page stood for 0.5 s: the card stays until the phone has taken the screen away.
- **Film of 1 Jan, Back out of Phone and Messages** (`RecentApps.backs`, `backHome`): Android let the home screen in from the side with black around it. Opened from the home screen they now go into their icon, as with a swipe up. Opened from another app, Back is Android's as before. Off by air: `"backs": false` in the recents tuning.
- **Film of 1 Jan, the Phone app's first page** (`src/dialer/data.tsx` `readDataAhead`, JavaScript): an empty list for 0.5 s, pictures later. Calls and people are read while the home screen rests, and again after a change; pictures without a fade.
- **Wi-Fi and the like in the Control Center** (`QuickTap.kt`; film of 1 Jan: the screen stood still for 3 s): that is the picture which hides the phone's own panel while the switch is pressed in it. It goes as soon as the panel has; what each step took stands in the problem report ("Quick tap: picture … panel … pressed … shut … ms"), as the slow one is not known yet.
- **A tap on a card before the list is whole** (`RecentsView.soon`, `RecentApps.rise`): it is kept until the cards are there; the window takes touches from the moment the finger is up.
- **Problem report** (9:07 am): forty lines "Unsupported type for radius property: Null" at a time crowded it out. They come from styles whose radius goes away; found by a hook on React's own updates, mended in the App Library's small icons, Settings, the lock screen editor, lists, the call screen. "A resource failed to call close", twice: nothing of the app's own was found open.
- Not faults, left as they are: a finger that stands still on its way up from a call opens the recent apps, as from any app; the battery's per cent goes while two things are in the pill, as there is no room.
- **The next alarm with its app** (`BarRoom.kt`; `preview/alarm-app`, look 2, the owner, 1 Jan: "2"): `nextAlarmClock.showIntent.creatorPackage` gives the app; none given: the clock sign stays.
- **keyboard-foot**: the keyboard comes up at its right height at once. It learnt the room for the phone's own line only after it stood, so it was too low for a moment, with that line across the space bar (seen on a virtual phone, 1 Jan). Compiles; not tried.
- **glass-quiet** (the owner, 1 Jan: "Clock liquid glass is not implemented perfectly"): the clock stood flat and white until the shape of its figures was worked out, and with each new minute it stayed on the old one as long. A coarse shape now comes first, in a quarter of the time. And while it was flat each picture of the page asked for the next one without end (`onPreDraw` went by `recorded`). Seen on a virtual phone: flat before, glass after.
- **recents-front-first** (the owner, 1 Jan: "Fix this"): the recent apps begin with the app that was left just now. Where the list comes over the phone's own one (no finger heard), it was read from Android's record of use alone. On a slow phone Android tells of an app's window before it notes its use: the list made in between began with the app before, was kept, and a tap in the middle opened that one (Settings in place of Pill Box, kind `deaf`, 1 Jan). Now the list remembers for which app it was made and is used for no other; that app, by the word of its window, is put first. At home, or under a pop-up whose page is not known, the record has the say as before; a closed app is not put first. Test: `t_grab.py kind=deaf grab used first`.
- **bar-words-over-sheets**: over a page of its own window (the clock's editor) the bar's words kept the colour of the page behind when no picture of it was to be had. Compiles; not seen to help yet.
- **Look 3 of the lock screen's notification cards** (`preview/lock-shapes`, chosen by the owner on 1 Jan: "3"; in this APK): round ends and round app icons of 40 in them, "Clear all" and "more" in line with the cards' edge. The cards were 55 high with corners of 32: the glass (LiquidGlass.kt, `curve`) does not cut that down to half the height as Android's own corners do, so each end came to a point. `cornerOf` in `src/lockscreen/LiquidGlass.tsx` keeps a plate's corners within half its height.

**The APK before it** (the owner, 1 Jan 2027, ~00:40 am: "Add the glass clock and build APK"): run 53024623961, artifact 18355047503, fingerprint ee9c973b1031d96d118558aff797a0e21e89baa8. Air updates from here reach it no more.
Tried on the computer only (Kotlin compiles, Robolectric, `scripts/check.sh`), nothing of it on a phone.

- **No clock in the Notification Center** (the owner, 1 Jan: "Delete the notification center clock.", look 1 of the preview: no date either; since 2 Jan the day and its date are there again, see above). JavaScript only, sent by air to the newest APK. The switch "Large clock" went with it: off, it had only made the clock another size. What was saved for that clock is passed over.
- **Sent by air on 1 Jan, 8:45 am (IST): the first tap on a card of the recent apps did nothing** (the owner, 1 Jan: "Fix the card tap"). Where the phone's launcher takes the finger at the foot for itself, the theme's access heard the rest of it alone (`HomeEdge.listen`).
  From Android 15 on the dispatcher keeps the fingers of each "device" apart, so the theme's own tap at the corner no longer ends that one: it never heard it lifted, took the next touch for the same finger and gave it to the launcher that had pilfered it.
  Seen in `dumpsys input` (`[Gesture Monitor] … touchingPointers`) before the lost tap; where Android had heard the end ("no displays touched") the first tap opened the app. Now `listen` is false from Android 15 on (`src/support/footFinger.ts`, a `recentsTune`, no APK):
  the phone hears every finger to its end, the theme's cover lies over what it shows. Test: `t_grab.py`, kind `all` (as now) against kind `ears` (as before).
- **Sent by air on 1 Jan, 8:45 am (IST): faster start and a quieter phone** (the owner, 1 Jan: "Improve the performance of the app interms speed and app performance."). `src/design/later.tsx`: only the home screen's code is loaded as the app starts (150 of 268 files, 0.70 of 1.48 MB); Recent apps, Search, the centres, Settings and the lock screen follow one by one from 1.5 s on, or as they are asked for. A call or a message that wakes the app loads nothing of the home screen. The lock screen asks for the torch every 3 s and only where its button is (it was every second, and in each small picture in Settings too); the earphones' card asks for their battery alone, and for everything only each 15 s. Measured on a virtual phone, four starts each, from the first line of JavaScript to the home screen: 11.8 to 22.9 s before, 4.0 to 4.9 s now; Settings opened for the first time 11.5 s before, 4.0 s now (`virtual-phone/startm.py`, `held.py`).
- **Sent by air on 1 Jan, 8:45 am (IST): one face for the date** (`Face.tsx`): with "Sleek" the date's figures were the clock's tall ones beside round letters.
- **Sent by air on 1 Jan, 8:45 am (IST): the glass clock and date stood 14 dp too low** (`src/lockscreen/LiquidGlass.tsx`): the native prop `top` (from where the colours flow) is a layout name of React Native's too, so Yoga moved the view by it. `position: 'static'` takes no insets. Never name a native prop top, left, start, width, flex and the like. To be seen again on a virtual phone.
- **Sent by air on 1 Jan, 8:45 am (IST): the small Suggestions widget** (`src/widgets/parts/device.tsx`): on some widths its icons stood in one column, over the word above and cut off below. Seen on a virtual phone on 1 Jan; mended in JavaScript, to be seen again there.
- **Liquid Glass clock** (`LiquidGlass.kt`: the view, its shader and the light; `GlassField.kt`: the shape as distances; `src/lockscreen/LiquidGlass.tsx`, `figures.ts`). The approved look of `preview/liquid-clock/ios.html`, written over as AGSL.
  The view draws what lies behind it once more (a view named by its `nativeID`), blurs it and looks at it through the shader. From Android 13 on; below that, in samples and where nothing is named (`GlassOver`) the drawn glass of before stays.
  Lock screen: clock, date, torch and camera, the notification and music cards. The Notification Center's large clock had it too, until it was taken out (below).
  Saves from before version 8 take the new figures ("Sleek"), the middle of Clear to Tinted and at least 184 dp once, where the clock was of glass. At night the smaller clock is 150 dp with glass (110 before).
  `keyboard-tests/GlassDraw.kt.txt` (belongs to `modules/launcher-kit`) draws the real view with Android's own graphics into a picture; its shapes come from `keyboard-tests/glass-parts.cjs`, its wallpapers are named there. `preview/liquid-clock/face.cjs` and `face.py` made `faces/sleek.json`.
  Not known before the phone: how smoothly it runs (each glass is blurred anew while the wallpaper drifts), and how the light feels as the phone is tilted.
- **Other apps go into the pill and come out of its bar** (`AppFlight.kt`; the owner, 31 Dec: "Same like you should implement other apps", "Preview is fine go ahead").
- **The Clock's stopwatch in the pill and the Notification Center** (`ClockWatch.kt`; the owner's picture of 11:12 pm).
- **The owner's film of 31 Dec, 11:15 pm**: Stop said "Saving…" and ran on. Why is not proven. New: `PhoneRecorder.kt` tries more ways one after the other
  (notification, toolbar, card, the phone's quick switch, the recorder's own page) and writes into the problem report what the recorder is made of (`parts()`). Pause and Stop
  stay visible while it saves. Also: bar and call screen seen twice with an old time, the swipe up from the call screen played twice, the phone's
  own slide beside ours on Back, the recorder's time beside the caller's face, an empty pill, wrong words in an ending call's card, a white page when a call is placed,
  a wrong colour of the bar, the Phone app's card standing still at half size, the recorder's cut text in the Notification Center.
- Not changed: the battery's per cent leaves when a second circle stands beside the pill (no room); Back out of Messages has black edges (the phone's own movement).

The way to the glass clock: four looks (`page.html`, "Liquid glass is not full, improve more"), then `full.html`, then `ios.html` after Apple's own press pictures (no Apple picture is in this repository). To build: `python3 build.py OUT.html ios.html`.

**The APK before it**: run 53008907835, artifact 18348486460, fingerprint cf710d0a (valid to 30 Jan 2027): the call screen goes into the pill and comes out of its bar.

What follows went into the APK before it, approved by the owner on 31 Dec, ~9:15 pm (the owner, 31 Dec: "Implement expect 1", all of the
eight ideas but App lock; and "In the night time it is very light"). Nothing of it was tried on a phone.

APK: run 52993634065, artifact 18341932992, fingerprint 6e07bd17 (valid to 30 Jan 2027). Air updates from here reach only this one.

- **Focus** (`FocusModes.kt`, `src/focus.ts`): Work, Driving, Sleep, Personal. Who may call and write goes through Android's own Do not disturb
  (starred, contacts, everyone; whoever calls twice); its settings of before are kept and come back. By hand from the Control Center or at set hours
  (alarm). With the Night routine the two hand over to each other. A wallpaper of its own is JavaScript.
- **Screen time and daily limits** (`ScreenTime.kt`, `AppLimits.kt`): out of Android's usage events; a page over the app when its time is up. Needs Usage access and the service.
- **Charging clock** (`StandBy.kt`): locked, on a cable and on its side; three looks, dim and red in the dark.
- **Tap the back twice** (`BackTap.kt`): off until chosen; the acceleration sensor runs only with the screen on. How firm a tap is on this phone is a guess: three strengths to choose from.
- **Keyboard: copied words** (`Clips.kt`: a day, 15 at most, what an app marks as secret is left out, never leaves the phone) **and short words** ("adr" for the whole address).
- **Brighter nights** (the owner, 31 Dec: "In the night time it is very light", asked: the screen is too dim). Two things dimmed at once: the auto brightness went
  to 1% in the dark and Extra dim took 40% of that by itself. By air (`src/easeNight.ts`, once): Extra dim no longer comes by itself, neither in the dark nor with the Night routine. In this
  APK: the auto brightness gives 3.2% in the dark (was 1%), 6% at 2 lux (3%), 12% by a lamp (8%); from 400 lux up nothing changes; what one had added by hand is carried over
  (`autoLightOwn2`). The charging clock is lighter in the dark too. The numbers are the share of the phone's highest brightness and were worked out, not measured.
- **Tried on the computer** (Robolectric): 10 tests with pictures for the new parts (`keyboard-tests/NewParts.kt.txt`, belongs to `modules/launcher-kit`, package `expo.modules.launcherkit`), 31 for the keyboard.

What follows went into the APK before it, approved on 31 Dec, ~7:30 pm ("Build look 5 and APK"). Nothing of it was tried on a phone.

APK: run 52982790027, artifact 18336988861, fingerprint c2efb045 (valid to 30 Jan 2027). Its last air update: d07c17b.

- **Lower keyboard, look 5** (`modules/keyboard`): no row under the keys (312 → 266 dp), the space bar as long as before. The comma key held opens
  the emoji, the 123 key held the menu (languages, settings, other keyboards, one hand, emoji), the microphone stands over the keys at the right. Android's own
  row under a keyboard is asked to go (`captionBar()`, as Android's own page for keyboards says); whether ColorOS does so is not known.
- **Newest screenshots and recordings over the keys** (`Album.kt`, `ShotsView.kt`): those of the last hour as the keyboard opens in an empty field, or one made while it
  is open; typing brings the words back. A tap hands it to the field (`commitContent`), else to that app's share page, else to the phone's list. In our own
  Messages it goes into the open chat (`here`). Not in passwords, not on a locked phone. Needs "Allow all" for photos and videos; only screenshots and screen recordings are looked for.
- **Tried on the computer** (Robolectric draws and taps the real Kotlin code): `keyboard-tests/`, 31 tests. To run: put the `.kt.txt` files into
  `modules/keyboard/android/src/test/java/com/phonethemes/keys/` of a *copy* of the app after prebuild, add `build.gradle.txt` to that module's `build.gradle`, `./gradlew :keyboard:testDebugUnitTest` (~25 s).

- **The recording was missing from the pill since 31 Dec, 4:55 pm** (the owner: "FIX THIS FIRST"). Cause, seen in the film of
  4:53 pm: "Clear" in the Notification Center hid the recorder's notification for 24 hours, as it does with all that Android does not
  let go, and Android then hides every new one of the same number. By air: a recording, a timer or the way somewhere is no longer
  hidden (`goesOn` in `ringing.ts`). In this APK: what was hidden comes back at once (`Ringing.bringBack`).
- **Screen record without the side bar** (the owner: "don't use the side bar option, you should implement normal like Wifi"): only the
  phone's own switch in its quick settings, under the still picture. The side bar is out of the code for the start, Stop and Pause; for
  older APKs it is switched off by air (`recorderWay.ts`).
  Not known: whether ColorOS's switch is found now. In the films of 30 Dec it was not pressed; the repair since then was not
  tried there, as the side bar came first. Pause has no other way left than the recorder's own notification, bar and card.

Previews: `preview/keyboard-lower` (looks 1 and 2), `preview/keyboard-same-space` (looks 3 to 5).

## By air to that APK (fingerprint a3b5c9dd), after the film of 6:36 pm (JavaScript only; nothing tried on a phone)

- *Different pictures* (the owner: "i need different wallpappers from Selected images", then "Yes, add it"): Settings, Wallpaper,
  Several, "Lock and home screen". The lock screen is half a round further on than the home screen, never the same picture.
- Battery saver switched on inside the Control Center: Android stops the blur that moment and the home screen stood sharp behind
  the buttons. The page now gets as dark as one without blur, and light again with it (`Panel.tsx`).
- A switch pressed under the still picture stood there small for two seconds: it is back at full size before that is taken.

The pill showed no screen recording in that film either: see the top.

Not ours: the narrow bar with File Dock and Screenshot in that film is ColorOS's own Smart Sidebar.

## In the APK of 31 Dec evening, after the film of 5:11 pm (owner: "Yes, build the APK"; nothing tried on a phone)

APK: run 52969483666, artifact 18331954223, fingerprint a3b5c9dd.

- Android's own status bar showed for one frame on the way home: the theme's bar faded out for a moment and came back. It now
  leaves only if it is still meant to be gone 0.3 s later. The cause is read from the film, not seen on a phone.
- Already sent by air as well (run 52968702118): wallpapers that take turns change with the next lock; the Phone app opens with
  its icon.

Still open from that film: the pill did not show the screen recording (the same code showed it at 4:53 pm). A problem report made
while a recording runs has the `Pill:` lines that say how the recorder's notification was read. (Found since, without one: see the top.)

## In the APK of 31 Dec after the film of 3:47 pm (owner: "Send update, build APK")

APK: run 52952476657, artifact 18325362283, fingerprint 1972af63. The App Library fix went by air to the APK e8bbd645
first (run 52954177056, group c86532f2-5c2b-4dfc-8e35-03f5a56c4ec1). A first try (run 52952141611) failed in
tests/nativeModule.test.ts, which reads the parked patches: run the checks again after parking one.
In this APK (nothing tried on a phone):

- Android's own recent apps screen flashed as our open list was left.
- On the way home, a blurred screen with a fading card where the kept home picture was not opened yet (likely cause).
- A picture of the App Library came forward on the way home, then jumped to the home screen.
- The battery widget jumped back a step as a finger rested on the home screen.
- Home screen and cards were seen through each other as recent apps opened and closed (shorter now).
- Dark empty screen on the way home with wallpapers that take turns: the phone's own wallpaper is the real picture again,
  and "Every unlock" is told in time. With a timed pace the one before may show for a moment after a change; the dark
  stand-in (b09f02c) was there to avoid that, so ask the owner which they want if it bothers them.

## By air to the APK e8bbd645 (sent 31 Dec, run 52945175874, group 49282f08)

- *Softer Messages* (the owner: "Also Improve the Message app User interface with Smoot & Soft", then "Yes, make it softer" to the film "now / softer"): chats as rounded cards with a count for new ones, softer colours and faces, soft bubbles, the list steps back as a chat glides over it, rows and bubbles come in gently. JavaScript only. Seen in a browser with made-up chats, not on a phone. Unlike the film, older bubbles step up at once.

## In the APK after that of 31 Dec evening (run 52943063713, built; fingerprint e8bbd645; the owner: "Send update & build APK", then "Start new apk build"; computer checks and 30 tests on a stand-in for Android, nothing tried on a phone)

- *Faster opening and closing* (the owner's film of 2:03 pm: opening 1.0 s, going home 0.6 s; film "now / faster" sent): the card's springs `haste` 1.5 times as quick; `STAYS` 320 ms (was 430) and the card goes in 110 ms; on the way home out of an app the kept picture of the home screen stands behind the card at once, the screen itself is asked for 60 ms later (it wakes on the same thread), and `seen` clears only once it has the focus and was drawn twice (900 ms at most), so the phone's wallpaper is not seen in between. `recentsTune` by air: `haste`, `stays`, `asks`, `homePicture` (false: without it).
- *Comma key* ("Also improve keyboard like add comma symbol"): a comma before the space bar and a full stop after it (Hindi: danda), held for more signs; a number on each key of the English top row, written when it is held. Two switches in Settings, Keyboard.
- *The free room of the status bar* ("8 automatic", "Implement all 8", "based on the space on status bar and which one is priority wise"): `RoomRules.kt` decides (hot, no internet, missed calls, next event, earbuds low, time to full, next alarm, rain; then storage, mobile data, steps, weather in turns), `BarRoom.kt` reads and opens at a tap. Pictures: `preview/bar-space`. Least certain: ColorOS's time to full.
- *Messages knows its role* (`isRoleHeld`; likely cause: `getDefaultSmsPackage` says no without READ_CELL_BROADCASTS, not proven).
- *A notification that would not open* (31 Dec, 2:20 pm, no picture; which app is not known, cause not proven): where its own tap is refused (cancelled), the app itself opens now; a lock screen left behind has no say over an open phone.
- With it the wallpaper fix below.

## In the APK of 31 Dec, evening ([download](https://github.com/MySoftwares1996/Phone-themes/actions/runs/52921105944/artifacts/18310974168), fingerprint ab989129; the owner: "Send the update, build APK and give me the download link"; computer checks only, nothing tried on a phone)

- *Keyboard* (`modules/keyboard`, Kotlin; `src/keyboard.ts`, `help/keyboard.tsx`): as in the film of `preview/keyboard-messages`. One switch: with the theme's service on, `putKeyboard` puts it on and chooses it; else Android's list and question.
  The keyboard of before is kept for the way back. Words and guesses stay on the phone; nothing is learnt in password fields. Grey words stand in the bar over the keys, not in the other app's field. Telugu and Hindi are guessed, not mended.
- *Messages* (`modules/messages`, `src/messages`): the phone's message app once Android has been told so (role SMS). Own reader and writer for picture messages (`Pdu.kt`); a group's words go as one SMS to each and stand as one bubble in the group's chat;
  pictures, and groups that came as picture messages, go as one. "Send later" and "Remind me" are alarms (`Sending.kt`), put anew after a restart. A code goes to the keyboard's bar. Hearts and effects are kept here only. Its screen is a second
  task of the app (`MessagesActivity`); `OwnApps.kt` tells the launcher's recent apps, pill and status bar about it, as about the Phone app.
- *Night routine* (idea 6 of `preview/six-ideas`, `NightRoutine.kt`): Do not disturb (favourites, repeated callers, alarms and media are heard), Extra dim and the theme's dark pages from bedtime to morning. Only what it switched on is switched off again.
- *Signs for ring, vibrate and silent*: the owner's choice 4 of the picture of 31 Dec, in the Control Center, the volume card and the pill.
- What the computer tried: the keyboard's rules and its picture (9), the messages' store, broadcasts, codes, sending, retry, plans and picture messages (11) on a stand-in for Android; Messages' screens in a browser. Not tried: a real SIM, the phone company's
  picture messages, ColorOS's own ideas about message apps, Android's questions.

## By air to the APK ab989129 (31 Dec, JavaScript only, computer checks only)

- *Wallpapers that take turns* (31 Dec, "Wallpaper frequency also not working properly"; in the APK e8bbd645): the phone's own wallpaper can only change in the dark and with quick turns once an hour at most, so one whose turn was over (Berry) was seen on each way home before the one that is up (Silver).
  With turns of an hour or less, and "New every hour", a dark quiet one hangs there for good (`tellPhoneWallpaper(…, often)`); slower ones are followed as before. On a festival the turns go on (the day's picture took their place on the home screen, and not on the lock screen). The lock screen tells its cover of a new one at once, not after 1.2 s.
- *"Use this app" in Messages did nothing* (the owner's film of 31 Dec, 1:30 pm, and picture of 1:43 pm, on ColorOS): it was the message app already, so Android closed its question unseen; only this app did not know (see `messages-role.patch`). Meanwhile the theme's recent apps came over the page, so that the next tap fell on a card.
  `learn` in `src/messages/native.ts` knows it by READ_SMS and RECEIVE_SMS, which come and go with the role. `src/messages/ask.ts`: closed within 1.2 s and still not the message app, Android's page of default apps opens with the words what to tap; "Allow messages" for a phone that keeps the permissions back. `src/recentsInPlace.ts`: no recent apps over Android's question and list.

## By air after the APK of 31 Dec, afternoon (JavaScript only, computer checks only)

- *People in Search* (`SearchPeople.tsx`, `searchPeople.ts`): name or three digits; call (asked first, `useCall.ts`), WhatsApp where that person has it. *Settings in Search* (`SearchSettings.tsx`, `searchSettings.ts`, `controlcenter/flip.ts`): the phone's switches and pages, and this app's own.
- *Suggestions by the time of day* (`openedApps.ts`, setting `openTimes`): learnt on the phone from now on; "Used in the morning" and the like once four apps are known for that part of the day.
- *Earphones card* (`earphones.ts`, `EarCard.tsx`): only on the home screen, only when something was newly connected in the last 10 minutes.
- *Easy mode* (`easy.ts`, `EasyHome.tsx`, `help/easy.tsx`): Settings, Home screen.

## In the APK of 31 Dec, afternoon (the owner: "Yes, build the APK and give me the download link"; computer checks only)

- *Extra dim* (`ExtraDim.kt`): a black see-through window over everything (0.55; by itself 0.4), always raised above the launcher's other windows (`ExtraDim.over()`); pictures of the whole screen are brightened back before they are looked at (`ExtraDim.clear`). By itself only with the auto brightness on, after 4 s under 1.5 lux; gone in light, and in daylight (1000 lux) also when switched on by hand, or when the brightness is turned up. A screenshot made with the phone's own keys shows the dark.
- *Low battery in the pill* (`LowBattery.kt`, kind "battery"): once at 20 %, once at 10 %, for 10 minutes, until the charger or "Not now". "Battery Saver" presses the phone's own switch, else opens its page.
- *Lock screen, swipe up* (`LockSwipe.kt`): the window itself watches the finger, and a phone that did not go on to its PIN is asked again.
- Their buttons and switches stay hidden in an older app, which does not say `supportsExtraDim` and `supportsLowBattery`. Nothing of it was tried on a phone; the two rules (`DimRule`, `LowRule`) were run with made-up light and battery levels.

## After the APK of 30 Dec, 9:30 pm (all of it needs the next APK; the owner: "give permissions whatever you need", "if needed any permission or approval you should take freely")

- **31 Dec, all with the owner's yes to its preview, computer checks only (testing is paused until the owner says "Start testing"):**
  - *Notification Center:* the row at its foot is Torch, DND, Clear, Camera (`NcFoot.tsx`, `ClearButton.tsx`); Clear is there only while something can go. Six other looks of the button are in its options. Buttons and arrow only where the app brings some, Snooze only for some apps, a swipe to the right clears.
  - *Clocks:* 16 faces, 3 ways to stand, 6 looks, 7 places of the date, for the lock screen, the Notification Center and the theme packs (`Face.tsx`, `LockClock.tsx`, `config.ts` version 6). A clock chosen before becomes the nearest one.
  - *Auto brightness of our own* (`AutoLight.kt`, `LightSense.kt`): the phone's own often missed a dark room or the sun. The light sensor is read while the screen is on; brighter after 0.2 to 0.7 s, darker after 1.2 to 2.2 s, a lamp that flickers or a hand over the sensor changes nothing.
    A move of the slider with auto on is remembered for that kind of light (4 kinds). In direct sun the phone's own auto gets the screen for its extra brightness. Off: the phone's own auto is as it was. The logic was run with made-up days; no real sensor here. Least certain: what ColorOS makes of the brightness it is given.
  - *Air update of 31 Dec, afternoon* (JavaScript only; the owner: "Build all five", then "Mostly of all features should go out over the Air update only"):
    a message with a code opens by itself with a blue "Copy 482913" (`code.ts`, 15 minutes long; Android 15 and later may hide such words from the app, then there is no button); after Clear the button says Undo for 5 seconds (`UNDO_MS`, `UndoButton`; the notifications leave the phone when they are over, or at once when the page goes);
    clock colour "Wallpaper" (`ink.tsx`, `tones.ts`), read from the picture also for own photos (`smallPng.ts`).
    Lock screen, swipe up: a shorter way or a slower flick is enough, a finger that Android takes away at the foot counts (`FootSwipe`), and a list at its end lets the swipe through (`CardList`).
  - *Control Center:* the signs of its three pages stand at the top between + and power (`Tabs` in `CcFaces.tsx`), and a swipe from right to left leads from the controls (all their pages) to the music and the connections. On a phone that lies on its side the signs stay at the right. JavaScript only: after the APK of 31 Dec, by air.
- **A film on its side stays large** (the owner's film of 30 Dec, 11:13 pm: "if click swipe down it is open notification some times it is open notification center thats why this video came to small video only"). Two causes. The strips at the top edge
  (`TopSwipe.kt`) were as wide as on an upright phone, so beside them the finger pulled the phone's own panel: they are as wide as the lying screen now. And a video app shrinks its film as soon as it is told that the person leaves it
  (`onUserLeaveHint`): the centres open with `FLAG_ACTIVITY_NO_USER_ACTION`, which tells nothing (`PanelActivity.open`). An app that shrinks its film all the same is remembered (`filmsThatShrink`), and its film brought back to its size, from then on before
  it is seen (`leaves`). Both centres have a look for a screen that lies on its side. Tried with a film app of our own (`virtual-phone/films`), not with the owner's.
- **The status bar over a film** (`StatusStrip.kt`: `touched`, `unseen`, `BLACK`): it had no ground of its own there, and Android's bar with its words was seen through it. The film's upper edge is pictured as the finger comes down; until that is there the bar is black.
- **Stop, Pause and Resume of the phone's own recorder by the side bar of ColorOS** (`PhoneRecorder.kt`, `SideLook.kt`): the recorder's bar tells nothing of itself to other apps, so it is found by its look in a picture of the screen: the grey handle at the right
  edge, the bar behind it, the red sign. Its places were read off the owner's films. `recentsTune` can move them (`sideBar`, `recorderStop`, `recorderPause`). Tried with a stand-in drawn after the films (`virtual-phone/sidebar`), not with ColorOS.
- **Recent apps, small gaps** (`RecentApps.kt`): the list opened by itself once after a new version was put on, as the phone's own page was still seen while the home screen came in over it (`windowCame` waits until the home screen has had the focus,
  `homeHad`, or for 0.5 s). A page that comes to the front slowly, a call for one, stayed hidden under the open list: it is looked for up to six times now (`looksFor`), and what rings shows in the pill at once while the list is open (`Running.kt`).
  Nothing that the phone's own launcher tells of, nor the app that the list was opened out of, closes the list any more (`window`).
  A finger that the phone takes for itself is covered at once (`HomeEdge.chase` → `RecentApps.gone`), also when it lay on the line for a while first (`RESTED_MS`; 0.25 s before): out of Android's Settings, still loading, the phone's own list was seen.
  Android is asked for the windows (`StatusStrip.whole`) and told what the service listens to (`HomeEdge.listen`, `deafen`) on other threads than the main one: both can take long while a page opens. The line "recents: N cards …" says how long the window took.
  What hides the phone's own list is drawn first, and the status bar, a new window each time, goes above it a moment later (`RecentApps.bar`, `RecentsView.gap`, `StatusStrip.curtain(up, drawn)`; tune `first`). On a mere sign of the phone's launcher
  the app's last look is there at once (`showsSoon`, `StatusStrip.knows`; tune `soon`), and its true picture takes its place as it comes (`RecentsView.wears`).
- **The bars come back when Android connects the theme's access a second time** without an end before it (`LockScreenService.linked`): every window goes with the first connection. (After a force stop with the access given back at once, Android itself may keep
  two connections and shut the one that counts: "BadTokenException" in the log, no bar, and only another force stop or a restart of the phone helps. The app can do nothing about that; the tests wait until Android has taken the access away, `on.sh`.)
- **The Home button closes every card over the home screen** (`src/design/Popup.tsx`): the options of a widget, the page of new ones, a note's page, the question before something goes. They stayed, and swallowed every swipe on the home screen.
- **Search and the app drawer lie on frosted glass again** (`src/design/Frost.tsx`): expo-blur 58 forgets the strength it was given first as it learns what lies behind (`setBlurTarget` clears it), so it is told once more a picture later.
- **A bottom icon without an app says so** (`src/apps.ts`): "This phone has no app for Messages". A tap did nothing at all before.
- **Settings follow the phone's dark look at once; slim sliders go on from where a finger was taken away; a timer that is over leaves the pill; "Saving…" while a recording ends.**
- **With Android's largest letters** a name beside a value was broken in the middle of a word (`longestWord` in `src/components/help/ui.tsx`), and "Do not disturb" was cut in the Control Center (`WIDE_GROWS` in `TileViews.tsx`).

## Mended in the complete test of the app (owner, 30 Dec: "Start the complete App testing from Scratch with emulator ... If any errors or bugs found we need to reapeat loop until all succes") - in the APK of 30 Dec, 9:30 pm

Tried on two virtual phones (Android 15, 360 x 791 dp) at the same time; the tools are in `pending/virtual-phone/`.

- **A finger that is taken away** (`src/design/dragging.ts`, `tests/hand.ts`, `tests/fingers.test.tsx`): when Android refuses a gesture that has begun, or another one takes it over, it ends with neither "let go" nor "taken away". A widget whose corner was
  pulled stayed 6 % too large, a slider of the centres stayed swollen, a notification's card half way out. Whatever was held now goes back by itself.
- **The status bar's words over the launcher's own light and dark pages** (`StatusStrip.kt`, `watch`, `follow`, `peek`): white on white over the page "Widgets", black on the dark home picture after it. What pops up over a page is a window of its own, and
  the page does not draw again for it: it is followed as the page is, and looked at again after 0.4, 0.9 and 2 s where the look does not match what the page asks for.
  A picture of that window which cannot be had on a busy phone counts as "not known" (`lay`, `pageOf`): what lay behind it was taken for the page before, so the words turned white again, or a band of wallpaper stood at the top.
- **Android's own bar above the pill's large card** (`choose`, `watch`): in a call or under a banner Android keeps its bar up over a page that hides it; on a phone that was once slow to say so the strip believed that it was gone. The page itself is told (`asksForBar`).
- **Editor of the Control Center** (`EditGrid.tsx`): a screen reader was told the wrong place for every button outside the first column (Android cuts a view's place to each of its parents; the view that moves lay beside its narrow parent). A finger always hit the right one.
- **Widgets on a full home screen** (`shared.tsx`: `roomOf`, `signOf`, `fitsIn`, `Beside`; every file in `src/widgets/parts/`): the Battery widget computed a letter size below zero on very low cards, which empties the whole home screen; the small month of the Calendar had its days under the wrong
  weekday; words and numbers were cut or tiny. Every widget has a form for little room now; the usual sizes look as before. `tests/widgetSizes.test.tsx` draws each in every state and size (Android shrinks words down to 4 dp where `adjustsFontSizeToFit` stands: only for numbers and our own short words).
- **Small things:** "Try again" of a low weather widget was cut off (`weather.tsx`); a button for an app that the phone does not have says which one ("No calculator app was found on this phone.", `Controls.tsx`); Settings, Bottom icons: white signs on white; long names of
  cities in a small world clock shrink a little before they are cut, and a very small one shows only as many cities as have room (`clock.tsx`); the play button of the resting Music widget was cut off on a full home screen, it stands beside the words
  there (`device.tsx`); "Add widget" for a widget of another app was white and empty while Android asked (`AppWidgetPicker.tsx`); "Weather" and "No more events" are whole on the smallest cards (`shared.tsx`, `calendar.tsx`).

## The pill stays small (owner, 30 Dec: "This marked large bar no need, normal pill is fine. This large pill should show only if I click small pill bar only.") - in the APK of 30 Dec, 9:30 pm

Commit `b8223b9`. `Island.kt` had a long pill that told for a moment what had begun ("Incoming call", "Recording"), over other apps and over the Notification Center (the owner's picture). It is gone, with its switch "Say
what starts". What runs stands small beside the camera; a tap opens the large card. One exception, asked for by the owner earlier that day: a ringing alarm or timer opens its card by itself (`Running.kt`, `begin`).

## New: Photos widget, move and zoom, Hidden folder, double tap to lock (owner, 30 Dec: "If any new features idea's, Enhancements, Upgraded do those first ... For all you can do with Approval") - in the APK of 30 Dec, 9:30 pm

Commit `5133f48`. `tests/photosWidget.test.tsx`, `framing.test.ts`, `moveAndZoom.test.tsx`, `hiddenFolder.test.tsx`.

- **Photos widget** (`src/widgets/parts/photos.tsx`): the owner's photos in turn, out of the gallery apps; copies are kept in the app (`photoWallpaper.ts`, `pickWidgetPhotos`), what is taken out is deleted there only. A tap shows them whole.
- **Move and zoom** (`src/wallpaper/MoveAndZoom.tsx`, `framing.ts`, `PhotoFrame.kt`): one photo for a wallpaper is first laid under two fingers on the whole screen, for the home screen blurred if wanted. Several at once are cut round the
  faces in them (Android's own `FaceDetector`: on the phone, no service, upright faces only).
- **Hidden folder** (`src/hiddenApps.ts`): the last group of the App Library, there only while apps are hidden. It opens with the phone's own question for finger, face or PIN and closes with the drawer. Hidden apps stay out of search and suggestions.
- **Double tap to lock** (`src/doubleTap.ts`; Settings, Home screen; off at first): needs the accessibility service, which the row says.

## Own photos out of the gallery (owner, 30 Dec: "if click add your own photos it should open the gallery or You should give the multiple galary apps"; previewed, "Add it and build APK")

Fingerprint `ee85e947...`. `PhotoApps.kt`, `src/wallpaper/photoApps.tsx`, `tests/photoApps.test.tsx`.

- A tap on "Add your own photos" asks "Choose photos from": every gallery app of the phone with its own icon, and "Files" (Android's file page, which was all there was before). With one gallery only it opens straight away, with none
  the file page does. The same for "Choose your own photo" and for the lock screen's editor, one photo each.
- An app counts as a gallery if it says so itself (`APP_GALLERY`) or knows "pick a picture". It is asked with "give content" first: that comes with the right to read what is given, and is made for several. "Pick" is the second way.
  Android 13 and later lets an app be asked by name only in a way it lists for itself, so nothing is added to the question.
- Several photos at once where the gallery allows it; whether ColorOS's own does is not known. "Files" and Google Photos do. They join in the order they were chosen in, after what was tapped meanwhile.
- The sheet (`choice.tsx`) is now drawn in the newest of its places, so it also lies over the lock screen's editor, which is a window of its own. `onGone` tells once it is away.

## The lock screen's cover, the ringing alarm and the black status bar (owner, 30 Dec: "Add it and build APK") - APK `a77a2dcd`

Fingerprint `a77a2dcd...`. Computer checks only; not tried on a phone.

- **Android's own lock screen** (owner, films 8602 and 8603: "this android default lockscreen is coming some times ... must"). No app can switch a secure lock off. In the film the screen is off for less than a second,
  the phone's own lock screen is there at 2.94 s and still at the end, 4.0 s, and the launcher's status bar came over it only at 3.69 s: Android's messages that the screen went off and on
  came that late, and the lock screen is only started by the first. `LockCover.kt` listens to the display itself, which tells at once, and lays the lock screen's wallpaper over everything until
  `LockScreenActivity` has drawn itself (`up`), then fades. Not on the always-on picture, not in calls, not while an alarm sounds, not over the camera or the PIN page; 2.5 s at most, then not again for 30 s. It takes no touches.
  Least certain: a fingerprint read through the glass needs a bright spot, which the cover may hide for the moment it is there. The report has `Lock screen: covered for ... ms`.
- **A ringing alarm** (`Ringing.kt`): Android tells that an alarm sounds, not whose. `rings` in the list of notifications; in the pill a card that opens by itself five seconds in (Android's own banner has the first moments), with
  the alarm's Snooze and its stop button in red; one without any notification is made up ("An alarm is ringing", Stop, a tap opens the clock). What an earlier swipe hid for a day is brought back at once.
- **Black status bar** (previewed; Settings, iPhone status bar, Background: "Like the screen", as it comes, or "Always black"): `ground` in `barLook.ts` and `BarLook.kt`. `StatusStripView` paints the black over whatever ground it has and keeps
  the words white (`floor`). All else about the bar goes on as before, also the pictures of the app in front: recent apps are made of the same ones. It goes in films and games as before.
- **Centres:** the blur behind them comes in 8 steps, not 24; each is a call to the system on the drawing thread.

## Openings that lag, an alarm nobody sees, the lock screen's look (30 Dec, 4:33 to 4:50 pm) - air update for the APK with `675f2186`

Owner: "Fix any bugs or issue", "In the background alarm is ringing but it is not showing directly and notification center also", "On the swipe up and swipe down opening
effects are may be some lagging is observed fix it", "send the air update once fixed". JavaScript and pictures only. Computer checks only; not tried on a phone.

- **What the film showed:** from the finger to the first word of a centre 0.5 to 0.6 seconds; the App Library let go stood still for a moment, then jumped. The phone's recorder films
  30 pictures a second at most, so nothing finer can be read from a film.
- **Centres:** every part grew and moved by itself, and the inner light and shadow of each pane of glass (`boxShadow`, a blur) was worked out anew for each picture. Now each part is one
  picture for the phone until all is still (`AsPictures`, `Arrives.tsx`, `ROOM` for what reaches past a part's edge). The other centre is made only then. The phone's state and the notifications
  begin with what was read last and are read anew right after the first picture (`phoneState.ts`, `useNotifications.ts`). A pull on the home screen opens after 18 dp, not 46.
- **App Library:** the live blur under it is gone (under 5 % of the home screen shows through its colours; a dark ground in its place). The sheet sets off before the home screen is told (`SheetController.settle`), and the
  home screen under it is one picture while it moves (`StepsBack` in `App.tsx`).
- **Home screen:** it hears of every centre that opens (`AppState`), and read and drew itself anew just then: now later (`design/calm.ts`) or not at all (Back).
- **An alarm:** a swipe or "Clear all" put what cannot be cleared away for a day (`snoozeNotification`). As long as that lasts Android passes over everything an app posts under the same number, so the next
  alarm of that app rang with nothing to be seen. Now it is never put away: its own Stop or Dismiss is pressed, or it stays (`controlcenter/ringing.ts`). The lock screen had left out all that cannot be cleared, alarms too.
  Found in Android's source, not proven on the owner's phone. One put away earlier comes back only when its day is over.
- **Lock screen:** the wallpaper's front brought its heavy shadow over the foot of the clock: over the clock lies `*-edge.webp` now, with a fifth of it. No shadow cut off at the last card's foot. "Event", "Clouds".

## An empty blue screen on the way home (owner's film of 30 Dec, 2:00 pm) - in the newest APK

Owner: "Fix the blue screen when going home from Settings". Then: "Yes, build the APK and give me
the download link". Fingerprint `23eb5e8e...`. Computer checks only; not tried on a phone.

- **What the blue is:** the phone's own wallpaper, `#1E2A3A` to `#2E4057` to `#4F6D7A` from top to foot. That is "Slate" of the launcher's first versions, which
  set it as the phone's wallpaper; it was never set back when that feature was taken out (`ebd8c47`). It is seen whenever an app has gone and the
  home screen has not drawn itself yet.
- **Why it stood for 1.9 seconds:** from 61.05 to 62.65 s nothing of the launcher was drawn, neither the home screen nor the clock in the pill. At 61.26 s a finger had
  touched the phone's side bar. `TopSwipe` asks at every change of windows, and six times more in the three seconds after it, whether a large system window is
  Android's panel. It asked the side bar itself, on the thread that draws, and that app answers only when it has finished opening: the side bar and the home
  screen came in the same picture of the film. Worked out from the film and the code; no log of the phone was at hand.
- **What was done:** windows are asked on a thread of their own, in all places where they were asked on the drawing one: `TopSwipe.ask`, `QuickTap.ask` (the
  switches in the phone's quick settings, hundreds of questions a press), `RecentApps.lookAgain` and `window`, `LockScreenActivity.putBack`. An answer that comes when
  things have changed does nothing. Keep it so: `.root`, `rootInActiveWindow`, `getChild`, `find...` and `performAction` never on the main thread.
- **If it is seen again:** the problem report now has `Home: drawn only after ... ms`, and `Home: not drawn yet, busy with ...` with the very place.
- **Several wallpapers that take turns** (previewed on 30 Dec; the owner: "Add it and send update"), JavaScript only, for the APK with `675f2186`: Settings, Wallpaper, "One / Several";
  "Change" (every unlock, 15 or 30 minutes, 1, 3 or 6 hours, day), "Mixed order", own photos, a tap puts one in or takes it out (numbers show the order).
  - `src/wallpaper/turns.ts`: `wallpaper: 'several'` with `several: { ids, pace, mixed, from }` in the home settings and in each saved lock screen. Which one is up is worked out from the
    clock (or the number of unlocks) and `from`, so both screens agree without telling each other. `changeTurns` moves `from` so that the one that is up stays up while the list changes.
  - An unlock is counted as the lock screen is made anew in the dark; so "Every unlock" is offered only while the launcher's lock screen is on.
  - `src/wallpaper/Swap.tsx`: on the real screens (not in small previews) the next picture comes up softly once it has been read. This holds for every change of wallpaper.
  - Photos: files `turn-...` of their own, cleared as the Wallpaper page opens when no screen has them; several can be chosen at once since the gallery chooser. A saved file leaves them out.
  - The phone's own wallpaper follows turns quicker than an hour once an hour at most: with each, Android may start the pages of all apps anew.
  - "New every hour" went by hours of world time and so changed at half past in India, the home screen up to half an hour after the lock screen: now both on the hour.
  - Computer checks only; not tried on a phone.
- **The home picture as the phone's own wallpaper** (previewed on 30 Dec; the owner: "Add it and build APK"), in the newest APK: `HomeWallpaper.kt`, `src/wallpaper/phone.ts`, the switch
  "Also the phone's wallpaper" in Settings, Wallpaper (on from the start). Even a late home screen looks right: the same picture at the same place, only widgets and icons come in.
  - Set 2.5 seconds after the screen has gone off, once for each picture (`set` beside `key` in the preferences `launcherkit_wallpaper`), not in a call, only while this is the phone's
    home app. After three refusals it is left alone until there is another picture. The problem report has a line `Wallpaper: ...`.
  - Android takes the colours of buttons, switches and the keyboard of some apps from the wallpaper, and `src/pixel/md.ts` does too: from blue `#29638A` to copper `#8D4E2C` in the light
    look, by Google's own formula. Whether ColorOS follows is not known. It starts the pages of all apps anew then; the launcher's own go on (`assetsPaths` in both manifests).
  - The wallpaper from before cannot be read, and so not be given back: switched off, the last picture stays until the person chooses another.
  - Computer checks only; not tried on a phone.

## Names in the Control Center (30 Dec; in the APK of run 52716731643)

`Names.kt` reads them, `src/controlcenter/names.ts` asks for what Android wants allowed. The network's name is read once for each network
(`WifiManager.connectionInfo`, and where that says nothing a `NetworkCallback` with `FLAG_INCLUDE_LOCATION_INFO`), the Bluetooth device every two seconds
(the bonded one that is connected; without "Nearby devices", or where none says so, the name of what plays the sound). If a name is missing on the
phone: Location switched off, "approximate" chosen instead of "precise", or ColorOS keeps it to itself.

## The phone's own recent apps still came first (the owner's film of 30 Dec, 2:00 pm; in the APK of run 52716731643)

What the film shows, on ColorOS with gestures (`navigation_mode` is 2: the theme's own line at the foot is drawn): neither the home screen nor the
strip at the foot (`HomeEdge`) follows the finger, not once in four tries. The phone's list fades in as the finger rests and stood there for 0.1 to
0.4 seconds before ours came. So the phone keeps the finger to itself, or takes it as it comes down; which of the two is not known. Android lets no app
switch the phone's list off. **Not tried on a phone:**
- The home screen's picture and the newest apps are made ready while it rests (`RecentApps.rests`).
- At the first sign that the home screen goes (it loses the focus, it pauses, a window comes over it, the phone names its list) that
  picture lies over everything at once (`cover`), looks like the home screen itself, and our cards rise out of it. If something else came, it goes.
- Out of an app our list covers the phone's within 60 ms, no longer only after the apps were read.
- A finger that the phone takes as it comes down is no longer forgotten: what was made ready for it stays for 2.6 seconds (`lost`).
- `recentsTune` by air update: `focus`, `cover`, `ready` (false: without it), `look` (ms until the picture goes if nothing is known).
- In a problem report: `recents: the strip at the foot hears a finger`, `the phone took the finger … ms after it came down`, `the home
  screen went without a finger on it: …`. They tell which of the two it is, and which sign comes first.
- Also in the film: an empty blue screen on the way home out of the phone's Settings. See "An empty blue screen on the way home".

## Also in the APK of run 52716731643 (30 Dec, 2:40 pm; approved by the owner: "if apk is required you should start apk build")

Checked by the computer alone (types, lint, tests, bundle, Kotlin compiled, `RecorderCard` tried with the places of the film). **None of it was
tried on a phone or on ColorOS.** A problem report has the lines `recorder: …`, `Quick tap: …` and `Lock screen put back …`.

- **Stop and Pause of the phone's own recorder** (`PhoneRecorder.kt`, `RecorderCard.kt`). In the owner's films of 30 Dec the quick settings came
  and went without the switch being pressed, and nothing was said. Now in turn: the recorder's notification, ColorOS's own stop message
  (`com.oplus.screenrecorder.ACTION_STOP_SCREEN_RECORDING`, from public notes about ColorOS 17), its bar and card on the screen, the side bar at
  the edge of the screen (as the owner did it by hand), the quick settings. Pause has fewer ways and is the least certain.
- **Screen record in the Control Center** starts the phone's recorder (quick settings, then the side bar; the way that worked is
  remembered as `recorderStart`), is lit red while anything records, and stops it at the next press.
- **Every switch** is pressed directly and shows its true state in its colour: mobile data, NFC and Bluetooth no longer open a pop-up first. It comes
  only if the switch has not changed after six seconds. Night light and Cast now say how they stand.
- `QuickTap` opens the phone's quick settings a second time if they went away by themselves.
- **The phone's own lock screen in place of the theme's** (`LockScreenActivity.kt`): during a call ours was never shown; after a call, the camera
  or a PIN page left with the power button nothing brought it back. Now it is watched from the screen going off until the unlocking. Not over
  a ringing call, the call's own screen, or the phone's page for the PIN.

## In the APK of 30 Dec, about 11 am (approved by the owner: "Once complete all Start APK build")

From the owner's film of 30 Dec, 8:29 am:
- **Only the theme's recent apps, from the home screen and out of any app.** The phone's own launcher listens along with every
  touch. A strip at the foot of the screen (`HomeEdge.kt`, a window of the accessibility service, on a thread of its own) hears
  the finger; as it comes down, the service taps on a window of five pixels in the corner (`PhoneThemesSpot`): a tap of
  another "device", for which Android takes the finger away from everyone but the strip. The phone's launcher hears nothing more
  of it. Android 14 and later; proved on 15 against Android's own launcher. Not tried on ColorOS, 16 and 17.
- `RecentApps.foot` follows the finger over any app: the app's picture goes with it (`RecentsView.follow`), held = the cards,
  a flick = home, pushed back = the app stays, a tap goes on to the app (`HomeEdge.pass`).
- The finger is taken the moment it touches the line. Taken only once it went up (the first way), a fast flick was lost to the
  phone's launcher now and then; tried side by side on two virtual phones, and the first way deleted. Where it is lost all the
  same, the app's picture covers what the phone does. What this costs: a swipe along the line opens the app before (and back
  within ten seconds) by `RecentApps.before`, not under the finger; and the phone's own long press on the line (search by
  circling, assistant) hears nothing any more. `{"ahead":-1}` brings the first way back, a number waits that many milliseconds.
- **What the virtual phones showed** (Android 15, two at once, `virtual-phone/t_foot.py`). They are far slower than a real phone. With
  the finger 0.6 s on the line before it goes up, every check passed. With only 0.12 s the finger from the home screen came
  too early for the tap in all 3 tries: in 2 of them the phone's own list opened first and the theme's cards came over it. So on
  a real phone a very quick swipe, or a moment in which the phone is busy, may still show the phone's own list briefly. The
  log says which it was: `the finger is ours`, or only `the phone's own is open too`.
- The strip is laid at once after a fresh start of the launcher or of its access (`HomeEdge.look`), and a flick quicker than the
  app's picture is covered too: it was black for a moment.
- 0.75 s after our list is open the phone's own is called up beneath it, unseen: only there can an app be closed for good,
  locked, or put into a window (`summon`, `phones`).
- Android 14.0 also takes the finger from the strip: the service hears it itself then (`LockScreenService.hear`). Not tried.
- `recentsTune` for all of it, without a new APK: `take` (false: never), `apps` (false: only on the home screen), `ahead` (ms),
  `holdApp` (ms), `beneath` (false: the phone's list is not called up).
- **Pause / Resume and Stop for the phone's own screen recorder** in the pill's card (`PhoneRecorder.kt`): its notification has no
  buttons, so the buttons of its own small toolbar are pressed, a capsule is opened first. Stop is over when its notification or
  its toolbar is gone; only where the toolbar was not found the switch in the quick settings is pressed, as before. Tried with a
  stand-in (`virtual-phone/recorder`), not with ColorOS's recorder. The problem report lists its buttons if they are not found
  (`recorder: … buttons`); `recentsTune` can then name them by their place: `recorderPause`, `recorderStop` (1 is the first).

## In the APK of 30 Dec, about 8:45 am (asked for by the owner: "including of all pending items")

Compiles; not tried on a phone (the owner wants none of it tested on the virtual phone).
- A call that rings on after its screen was left for something else: in the status bar's pill over every screen ("Ringing", its
  card with Decline and Answer), in the Notification Center and on the home screen (`pt.left` in `CallNotifier`, `Running.actOf`,
  `ringKeys`, `CallIsland`; JavaScript `CallIsland.tsx`, `CallCard.tsx`). Another app's ringing call after five seconds.
- Digits typed quickly in a call each sound for their full time (`CallManager.sendDtmf`); a notification that changes all the
  time (a download) no longer keeps the app from being told of the others (`LauncherKitModule.notesListener`).
- A tap on the apps' icons in the status bar opens a small window with their notifications (`TopSwipe`, `StatusStrip.onIcons`,
  `PanelActivity.ICONS`). Three ways to look at them: list, cards, by app (the setting `iconsView`).
- The number in the battery is whole and in one colour; it was cut in two where the solid part ends (`StatusStripView.number`).
- The volume keys bring a slim glass bar, its dots the screen with all volumes (`VolumeKeys.kt`). The service asks to hear keys
  for it (`canRequestFilterKeyEvents`). Not with a call, a ringing phone or alarm, a locked screen or a camera in front.
- How loud calls are ("Speaker"), in the place where the volume screen shows the alarm until then.

- Recent apps, from the owner's film of 30 Dec, 7:47 am. On that phone the page is never told of a finger at its foot: our list
  came 0.1 s after the phone's own, which was seen (the "disturbance"). Two ways, each may be switched off by `recentsTune`:
  a see-through strip at the foot of the home screen that hears the finger first (`HomeEdge.kt`, `strip`), and a picture of the
  home screen over everything from the moment that goes without a finger on it (`RecentApps.homeLeft`, `cover`, `look`).
  Keep the one that works and delete the other.
- Asked for again within 0.45 s of being closed, the phone's own list stayed in front: looked at once more
  (`RecentApps.lookAgain`). Until then `src/phoneRecents.ts` covered it from JavaScript; taken out on 1 Jan.
- Screen record without a switch in the quick settings says so, in place of Android's "share your screen" (`QuickTap.kt`).

## In the APK of 30 Dec, 7:37 am (fingerprint 06d51865)

Recent apps drawn by the launcher itself, and the faults of the owner's films of 29 Dec, 10:57 pm, and of 30 Dec. With an
APK that lacks the native part the JavaScript keeps its own page of recent apps.

Recent apps (`RecentApps.kt` what happens when, `RecentsView.kt` what is seen and touched, `RecentParts.kt` the list and its
pictures, `AppWindows.kt` floating window, split screen and the phone's own list underneath):
- The cause of the disturbance, measured in the film: the phone shows its own list 0.3 s after the finger rests, our cover
  came as it was lifted, then the bare wallpaper, then our cards. Now one layer of the accessibility service lies over
  everything from the finger's first millimetres (`finger`, `peek`): it begins as a picture of the home screen itself, which
  goes back as the finger goes up, and the cards rise out of it. Over any other app it comes with the phone's word that its
  own list opens, the cards in the same places as the phone's.
- A card up = closed, a card down = locked or unlocked, touch and hold (or the three dots, or its name) = Floating window,
  Split View, Lock, Hide content, App info, Manage; Close all at the foot. Everything moves on springs that a finger can stop.
- Android 14 and later let no app stop another: "closed" is off this list, and the phone's own card is pressed too where the
  phone's list lies underneath (`PhoneList`).
- Numbers to turn without a new APK: the setting `recentsTune`, a small JSON (`own`, `edge`, `wait`, `hold`, `pace`, `grow`,
  `late`, `lands`, `most`); `{"own":false}` gives back the page drawn in JavaScript.

Opening an app: it grows out of its icon on that same layer, over whatever the phone does meanwhile (ColorOS pushed the home
screen aside and showed black between the two). Without the accessibility service it is the phone's own way as before.

The rest of the film:
- The phone app came up black: its window has the right colour from the start (`DialerActivity`).
- A switch pressed in the phone's own panel closes that panel for sure (`QuickTap.finish`), and the hotspot's button says how
  it stands (`StatusReadings.hotspotOn`).
- No dark band over a centre after the phone's own panel has gone over it (`StatusStrip.refresh`).
- A sign that is one whole white picture gives way to the app's own icon; something that runs is called by its name alone;
  the phone's screen recorder has a Stop key in the pill's card (`StatusParts.kt`, `Running.kt`).
- The centres' darkness and blur come together, drawn by the window itself (`PanelActivity`).
- A finger that rests on a page as a centre comes over it no longer opens anything underneath (`OwnScreens.Look`).

The three films of 30 Dec:
- **The launcher could end as an app was opened from the Home screen**: JavaScript asked on its own thread, and the layer over
  the screen was made there (`CalledFromWrongThreadException`). `Launching.open` and `QuickTap.press` go to the main thread now.
- Symbols of the apps that run or tell something, in the bar, the pill, its card and both centres: one that is only a white
  block, or empty, gives way to the app's own icon (`AppIcons` in `StatusParts.kt`, `AppNotification.icon`). For the icon of
  an app without an entry on the Home screen the permission `QUERY_ALL_PACKAGES` is needed.
- A switch in the phone's own panel: the button is lit at once (`hoped` in `Controls.tsx`), the cover stays until that panel
  has really gone, and its bare gap is a hair at the left edge, no longer a line across the screen (only if the phone cannot
  be read through that, `across`).
- The calculator is found by its name where it does not call itself one (ColorOS).
- In JavaScript: names under the buttons of the Control Center; a message lies over the page and moves nothing; the time is
  never behind the wallpaper (`placeOf`: a larger picture for a clock further down, or no front over it); the lock screen's
  editor grows out of its small picture; a strip of choices opens at the one in use.

## In the APK the owner asked for on 29 Dec (the fifth that day, 10:30 pm)

OTA updates from this code reach only that APK (fingerprint `e40f353dadeb8a4ed67c7b42203fff85122cf49a`).
Faults the owner showed that day, "use all advanced Android features to complete this app smoother and softer", and the
battery in three sizes.

The status bar:
- It takes the colour of the home screen as soon as that is there, also after a light app or a centre over one: it
  remembers how the top of each screen of the launcher looked last. A picture that never came no longer holds up the next.
- Its letters are black or white by what is really behind them, not only by what the page asks for. A screen that comes
  before the one it follows has gone (the swipe home does that) no longer mixes the two up (`OwnScreens.kt`).
- What lies behind an open centre is looked at again when it changes; a dark grey band stayed over the next app else.
- Settings → iPhone status bar → Battery size: small, normal (as the owner approved it) or large, the battery alone
  (`battery` in `BarLook.kt`, `cell` in `StatusStripView.kt`). The row is there only where `supportsBatterySize` says so.
  The number beside the battery keeps its place then: all of them get a little smaller where there is hardly any room.
- At 100 % there is no charging sign any more, in the bar and in the words of the charging animation.
- Letters and pill move by the time that went, not by the number of pictures: on a busy phone they were late.
- The phone app fills its whole window on Android 15 too, as Android 16 and later force it to anyway: there its page moved
  down by the height of the status bar while a centre lay over it.
- Home from an app that fills the whole screen (a film, a game): the bar comes with the home screen's look, no longer with
  that of the app before it (`StatusStrip.ownCame`).
- A notification or a shortcut tapped in a centre: the bar keeps the centre's blur and tint until the app is really there
  (`staying`); it showed the sharp wallpaper over the blurred page before.
- An app whose colour is known gives it to the bar as its window arrives (`opens`), not only when Android tells of it; one
  opened from the pill too (`Running.open`).
- No picture is taken while a centre that was left still lies over the app that comes (`passing`): the bar turned dark for a
  moment, and kept that dark colour for this app's next time.
- Letters of an app that stand just under the bar no longer make stripes in it (`calm`).
- Once a screen of the launcher is left, the bar looks for itself what is there (`look`, five times in five seconds): on a
  busy phone Android tells of an app long after its page is there. An app may take 20 seconds to come before the bar goes.
- The bar goes away only where Android's own is really gone (`bars`, asked of the window manager): on a busy phone the list
  of windows still lacked Android's bar while an app opened, and that one was then to be seen alone for some seconds.

Smoother and softer (Settings → Movement and touch):
- An app opens out of the icon that was touched, in a circle, or as the phone does it (`Launching.kt`, `openAppFrom`);
  cloned and work apps and the launcher's own phone app too. A place that is not near the finger is not believed.
- What else opens from a centre (a notification, a page of Android's Settings, the camera, a scanner, a shortcut of an app)
  comes over it, out of the card or the button that was touched (`Launching.soft`). Android lets a see-through page, which
  the centres are, fall off the screen while something else comes.
- Home has its wallpaper and its icons in the first picture, also after a centre, the lock screen or a call that ended over
  another app (`OwnScreens.passOn`). React Native took that for the end of the whole launcher and let go of all pictures.
- What is behind a centre is blurred little by little as the page comes, and clears as it goes (`PanelActivity.blur`).
- The blur can't stay missing any more: Android fades the first blur in by itself, seconds later on a busy phone, and the
  last step of that could write over the launcher's own last value; that is said again for eight seconds (`PanelActivity.settle`).
- A centre pulled down shortly after Home comes for sure: Android stops the one before it up to seconds later, and that
  closed the new one too (`leftAt`, `pulledAt`). So does one pulled down in the moment the one before it goes up: a page
  that has gone closes only itself, by its number (`panelGone`).
- The swipe back from the side takes a centre along with the finger (Android 14 and later, `onPanelBack`); taken back, the
  page comes back. A page that did nothing about Back for 700 ms is closed by the next one.
- A light tick of its own for each thing that happens, soft or strong (`Feel.kt`); without a motor that can do that, the
  phone's own touch feedback.
- The launcher's own screens ask for the screen's highest speed (`fastScreen`, `OwnScreens.speed`).
- `baseline-prof.txt`: Android compiles the launcher's own code and its start before the first use.
- The icon font is part of the APK (`expo-font` in `app.json`), so the icons are there in the first picture.

## In the APK the owner asked for on 29 Dec (the fourth that day)

That APK has the fingerprint `5a85ca6808da9f589209ab25003d846c776937b3`.
- Choices for the status bar and the pill, in Settings → iPhone status bar (and Black pill, and Apps there). They are kept
  as one text, `setting:barLook`, which `BarLook.kt` reads; `src/settings/barLook.ts` writes it. Nothing chosen is the look
  the owner approved. A later choice of the same kind can be added by an air update only where `BarLook.kt` knows its word.
- `setting:pillDown` is gone: the height is one of the choices (`down`).
- Begun again under an open Notification Center or Control Center, the bar no longer lets Android's show through.
- A banner that stays longer than ten seconds (a call that rings) no longer makes the bar believe that this phone always
  lists its own bar: from then on two bars were to be seen on the launcher's pages, until the service began again.

## In the APK the owner asked for on 29 Dec (the third that day)

That APK has the fingerprint `c5d05234430fda54baa64815ea8b25d1366ec482`. The owner approved the look on the page "Black pill preview":
- A thin light line goes round the black pill, the round one beside it, the open card and the round ones under it: black on
  the dark wallpapers could not be told from them.
- The whole bar (time, icons and pill) sits 4 dp lower, so that the camera no longer sticks out under the pill; where the
  phone tells the hole's real shape and that is lower still, as low as that.
- With the status bar switched off and on again, the pill and the apps' icons could stop following what runs (`Running.kt`).
- The small round ones under the open music card are no longer cut off on a phone with a much taller status bar.
- Timers, stopwatches and recorders of any clock app show in the pill (`Running.kt`). Google's Clock does not mark its timer
  as going on, so it was left out; others write the time as plain words every second, which is now followed as a clock.
  The owner's phone (ColorOS) was not at hand: how its Clock hands a timer over is unknown. If it still does not show, the
  problem report has a line "Pill: <the clock's package> …" that says how its notification is made, without its words. No
  such line while a timer runs means that this Clock posts no notification at all (realme's has a "Live Alert" instead).
- Expo 58.1.5 and all packages under it. `expo-file-system` is a listed dependency now.

It also brings the swipe that clears one notification in Notification Center; that is JavaScript, an air update can change it.

## In the APK the owner asked for on 29 Dec (the second that day)

That APK has the fingerprint `2d0a071dcf290d9a17c96314a08e8e2a7c2fae0b`. The owner approved the look on the page "Status bar preview":
- The status bar uses its whole width: the time, the internet speed, the icons of the apps with a notification (stacked),
  the signal of both SIMs, Wi-Fi or 4G/5G (only on the mobile network) and the battery. Its own letters (Roboto, in
  `modules/launcher-kit/android/src/main/assets/launcherkit`), and the preview's sizes on every phone.
- The black pill round the camera is 108 x 29 dp and shows what runs: music, timers, downloads, food, a cab, the way,
  calls, recordings, live scores, any app. A second one stands in a round pill beside it. A tap opens the card with the
  app's own buttons. It reads the apps' own notifications and players (`Running.kt`), and draws them alike (`Island.kt`).
- Never two status bars: the centres leave Android's bar where it is and cover it with what is behind them; the other
  screens of the launcher are covered by a picture of their own top until Android's bar is surely gone.
- The cover over the phone's own recent apps is the home screen's picture, and it fades.
- The call notification says "Unmute" while muted; both recorders say how long they run.
- Everything since the last air update: eight new wallpapers, the app menu, Recent apps, the faults of 29 Dec.

Tried on a virtual phone for ten minutes only (the owner cancelled the full test and wanted the APK).

## Before that

The status bar on every screen, the picture of the whole screen while a switch is pressed and the longer list of recent
apps went into the APK the owner asked for on 29 Dec (fingerprint `c9d9c737`): OTA updates from this code reach only that
APK. On the owner's phone since the same day.

Three native fixes from the full audit went into the APK the owner asked for on 28 Dec
(fingerprint `45117d5d`; OTA updates from this code reach only that APK; not tried on a phone yet):
a phone already lying face down rings instead of being silenced at once by "turn over to silence", the lock screen comes
back when pushed aside after the PIN pad was closed, and wide music covers are cut to a square instead of squashed.

Before that: the cover that hides the flash before the launcher's recent apps went into the APK the owner asked for on 28 Dec
(fingerprint `dfade9b8`): OTA updates from this code reach only that APK. Not tried on a phone yet.

Before that: replacing the phone's recent apps screen, no logo while starting and the launcher's own notifications in its
Notification Centre went into the APK the owner asked for on 28 Dec (fingerprint `7b371753`, rebuilt the same day with the Dialer listed and a shorter flash): OTA updates from this code
reach only that APK. Not tried on a phone yet; whether ColorOS's recents window is caught is unknown (the problem report
lists the windows seen, under `LauncherRecents`).

The step counter, lock screen return fix and plain dark window went into the APK built on 28 Dec (`bb4f0af2`).

Before that: the removal of automatic Bank mode's Android side and the sharper app icons went into the APK the owner asked
for on 27 Dec (the fourth that day). Not tried on a phone yet.

The last APK the owner asked for (27 Dec, the third that day) has the Bank mode button and the code audit fixes. Not
tried on a phone yet.

The fix that stops the call pill coming back over the call screen went into the APK the owner asked for on
27 Dec. Not tried on a phone yet.

The call pill stepping aside for banners and the native "Text colour: Auto" went into the APK the owner asked for on
26 Dec (the third that day). Not tried on a phone yet.

Before that: Clear taking another app's widget card away altogether went into the APK the owner asked for on 26 Dec
(the second that day).

Direct Cast and VPN buttons and the Quick tap fix for ColorOS's panel went into the APK the owner asked for on
26 Dec.

The owner's Dialer can send SMS ("Message", decline with a message) and record calls (microphone only). Code:
`modules/dialer/`, `src/dialer/`.

The uninstall box, the Clear style for other apps' widgets and the once-per-song music cover went into the APK the owner
asked for on 24 Dec, together with the calendar fix (a holiday no longer hides the next meeting).

## To do as part of the next APK build

## Already built

The lock screen and Android 17 targeting went into the APK the owner asked for with "all pending items" (24 Dec).
Not verified on a phone: the lock screen on ColorOS, and target 37 (check the swipe down on the home
screen and widgets from other apps).

## Done: the native clean-up (owner: "Write the clean-up and start the APK build", 23 Dec)

Deleted for good: the lock screen, the Phone app with its call service, the notification and control centre screen, the
status row over other apps with Live Alerts and the frosted banner, the charging animation, the edge handles, the
accessibility service "Phone Themes top swipe", the device-owner receiver, wallpaper setting, the icon styles and the
app shortcuts, with their manifest entries, styles and icons. What is left is in README.md, "Native code".

`NotificationCenterService` keeps its name: Android remembers "Notification access" by it.

If this app was ever made the phone's device owner (one adb command; the owner never reported doing it), that must be
given back BEFORE installing this APK, with an APK that still has `releaseDeviceOwner`.

What earlier APKs contained is in this file's git history (last long version: 2475ab7).

## The call screen goes into the pill (31 Dec, night; "Build it and APK")

Asked for: "I need like pill animation", the yes to the clickable preview, and one APK. New native code, so the APK of `6e07bd17` gets no more air updates from here; the new fingerprint is `cf710d0a`. Computer checks and drawings of the movement
only (frame by frame, on the computer); **not tried on a phone**.

- `CallFlight.kt` is new; the moving is done by the pill itself (`Island.Pose.PAGE`), in the bar's own window, which is as tall as the screen for that long.
- Into the pill: Back, a finger that goes up on the page (JavaScript only sees its beginning, `useTowardsPill`), and a finger from the foot while the own recent apps are on (`HomeEdge`). Home by the phone itself: the page is taken up from a smaller size.
- Out of it: a tap on the top of the bar, Answer on it, or the small pill where a tap opens the app. The real call screen starts under it and is shown once it is drawn, after 1.8 s at the latest.
- Back now sends the call screen away without ending it (it comes back quicker). The ear sensor is off as long as it is away: a finger at the pill would have blanked the screen.
- The page's picture is only in memory and goes with the call. Nothing of this happens on the lock screen, sideways, without the bar, or with animations off; `callFlight: false` in the tuning switches it off.
- Goes with it: the softer opening of the Messages app (`c8ac9a3`).

## Rolling back a bad over-the-air update
GitHub → Actions → "Roll back the last over-the-air update" → Run workflow. Blank group = the latest update on the
channel; phones then get the update before it (or the version inside the APK). Not exercised yet: the first real use
will show whether finding the latest group needs a tweak (the publish run's log prints its "Update group ID").

## Wished for the next APK: "Over apps: Like the app / Wallpaper" (2 Jan)

The owner saw the preview of a strip of the wallpaper behind the status bar over other apps (chat, browser, music). Not
written yet: StatusStrip.kt would paint a slice of the wallpaper instead of the app's colour. The App drawer and Settings
part went in by JavaScript ("Behind the bar", key `barBehind`).

## From the owner's film of 2 Jan, 7:24 pm (native, for the next APK; not mended yet)

- Stop in the theme's pill did not stop the phone's own (ColorOS) recorder: "Saving…" for ~10 s, then "Your phone's
  recorder didn't stop". PhoneRecorder.stop() found none of its ways; what its report() logs on that phone is needed.
- Leaving the Phone app or Messages to the home screen: the bare wallpaper, then that app's start screen (white with its
  icon) once more, then a blur, then the home screen, in about one second. Chrome and other apps go home cleanly. Only the
  theme's own screens, which live in the launcher's process, do this.
- Opening the Phone app: for a moment the clock is gone from the bar and Android's grey icons show.

## GitHub's phone: the bar solid over the home screen (2 Jan, run 53315363897, U1)
Over the theme's home screen Android's own bar stays listed among the windows on GitHub's virtual phone, so `StatusStrip.choose()`
keeps SOLID there (with `unlists` set once, `listedAnyway` never comes): a solid band (101,11,28) over a wallpaper whose top
is (63,37,44)–(124,57,58). The owner's film of 2 Jan shows the home bar steady on the real phone. For the next APK: over an own
screen that hides Android's bar itself, trust the screen rather than the list.

## Recorder Stop: the last way opens Android's own recorder (2 Jan, GitHub run 53320665193, K20–K22)
With a ColorOS-style recorder whose card does not come, Stop goes "Saving…", then "didn't stop", and then `byTile` presses
the phone's Screen record switch: on plain Android that is Android's own recorder, whose "Start Recording?" box comes up over
the theme. For the next APK, with the ColorOS Stop fix from the owner's film: `byTile` only for a recorder that is the switch's
own (systemui's for systemui's), never to stop another one.
