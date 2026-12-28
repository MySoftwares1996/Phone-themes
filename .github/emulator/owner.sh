# The "owner" part of run.sh: the steps the owner found not working on the phone, done the way they were done there,
# and filmed where what matters is how a screen comes in. Uses run.sh's helpers.

# Films the screen while "$2 …" is done, and keeps the frames from the first that moves on as one picture: $1 its name.
film_of() {
  local name=$1; shift
  adb shell screenrecord --time-limit 9 --bit-rate 8000000 /sdcard/film.mp4 >/dev/null 2>&1 &
  local pid=$!
  sleep 2; "$@"; wait $pid; sleep 1
  adb pull /sdcard/film.mp4 "$OUT/film-$name.mp4" >/dev/null 2>&1
  rm -rf "$OUT/film-$name"; mkdir -p "$OUT/film-$name"
  ffmpeg -v error -i "$OUT/film-$name.mp4" -vf "fps=30,scale=216:-2" "$OUT/film-$name/%03d.png"
  N=$((N + 1))
  python3 - "$OUT/film-$name" "$(printf "%s/%02d-%s-sheet.png" "$OUT" "$N" "$name")" <<'PY'
import glob, sys
from PIL import Image, ImageChops
frames = [Image.open(p).convert('RGB') for p in sorted(glob.glob(sys.argv[1] + '/*.png'))]
if not frames: sys.exit()
def differs(a, b):
    d = ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 16 else 0)
    return d.histogram()[255] / (d.width * d.height)
# Only the frames that are not the same as the one before: what the eye sees change.
kept, last = [], None
for i, f in enumerate(frames):
    if last is None or differs(last, f) > 0.004:
        kept.append((i, f)); last = f
kept = kept[:40]
w, h = frames[0].size
sheet = Image.new('RGB', (10 * (w + 4), ((len(kept) + 9) // 10) * (h + 4)), '#ff00ff')
for n, (i, f) in enumerate(kept): sheet.paste(f, ((n % 10) * (w + 4), (n // 10) * (h + 4)))
sheet.save(sys.argv[2])
print('  film', sys.argv[2], 'frames at', [round(i / 30, 2) for i, _ in kept])
PY
}

log "== The owner's steps: app menu"
animations 1
# Gmail among the big icons of its box, straight in the App Library, as a thumb would hold it.
open_drawer; see "Social" || open_drawer
if hold_node "^Gmail$"; then
  sleep 1; shot owner-app-menu
  expect "Add to home screen" "Holding an app in the App Library shows its menu"
  xy=$(find_node "^Add to home screen$")
  film_of added adb shell input tap $xy
  shot owner-after-add
  if screen_has "App Library"; then fail "After Add to home screen the App Library still hides the home screen"; else pass "Add to home screen goes to the home screen"; fi
  home; shot owner-home-with-app
  if there "^Gmail$"; then
    pass "The app is on the home screen"
    tap_node "^Gmail$"; sleep 5
    case "$(resumed)" in *android.gm*) pass "The icon on the home screen opens the app" ;; *) fail "The icon opened nothing (front $(resumed))" ;; esac
    home; sleep 1; hold_node "^Gmail$"; sleep 2
    tap_node "^Remove from home screen$" || fail "No Remove from home screen"
    sleep 2; there "^Gmail$" && fail "The icon was not removed" || pass "The icon can be removed again"
  else
    fail "The app is not on the home screen"
  fi
else
  shot owner-no-app; fail "Gmail is not to be seen in the App Library"
fi

log "== The owner's steps: recent apps"
adb shell am start -a android.settings.SETTINGS >/dev/null 2>&1; sleep 3; home
adb shell am start -n com.android.chrome/com.google.android.apps.chrome.Main >/dev/null 2>&1; sleep 4; home
# A finger that goes up slowly, rests, and only then is lifted.
up_and_hold() {
  local y i
  y=$((H * 80 / 100)); adb shell input motionevent DOWN $((W / 2)) $y
  for i in 1 2 3 4 5 6 7 8; do y=$((y - H * 4 / 100)); adb shell input motionevent MOVE $((W / 2)) $y; done
  sleep 1.6; adb shell input motionevent UP $((W / 2)) $y
}
film_of recents-in up_and_hold
shot owner-recents
if see "Tap to open|No recent apps"; then pass "Swipe up and hold opens recent apps"; else fail "Swipe up and hold did not open recent apps"; fi
film_of recents-out back
dump; screen_has "Tap to open|No recent apps" && fail "Back did not close recent apps" || pass "Back closes recent apps"

log "== The owner's steps: wallpapers"
wallpaper_page() { home; adb shell input swipe $((W / 2)) $((H * 72 / 100)) $((W / 2)) $((H * 72 / 100)) 900; sleep 2; tap_node "^Wallpaper(,|$)" && sleep 2; }
before=""
for name in Burgundy Glacier Silver Black Coral Violet Ocean Fern Dawn Night "Day and night" "New every hour"; do
  wallpaper_page || { fail "Settings, Wallpaper did not open"; break; }
  [ "$name" = Burgundy ] && shot owner-wallpaper-page
  if reach "^$name wallpaper$"; then
    sleep 1; home; sleep 1
    f="$OUT/_wall-$(echo "$name" | tr ' ' '-').png"; adb exec-out screencap -p >"$f" 2>/dev/null
    if [ -n "$before" ]; then
      python3 - "$before" "$f" <<'PY' && pass "$name can be chosen, and the home screen changes to it" || fail "$name was chosen but the home screen stayed as it was"
import sys
from PIL import Image, ImageChops, ImageStat
a, b = (Image.open(p).convert('RGB').resize((108, 240)) for p in sys.argv[1:3])
sys.exit(0 if sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) > 6 else 1)
PY
    fi
    before=$f
  else
    shot "owner-no-$(echo "$name" | tr ' ' '-')"; fail "$name is not to be found on the Wallpaper page"
  fi
done
python3 - "$OUT" <<'PY'
import glob, sys
from PIL import Image
files = sorted(glob.glob(sys.argv[1] + '/_wall-*.png'))
if files:
    ims = [Image.open(f).convert('RGB').resize((216, 480)) for f in files]
    sheet = Image.new('RGB', (6 * 220, ((len(ims) + 5) // 6) * 484), '#ff00ff')
    for n, im in enumerate(ims): sheet.paste(im, ((n % 6) * 220, (n // 6) * 484))
    sheet.save(sys.argv[1] + '/98-wallpapers-sheet.png')
for f in files:
    import os; os.remove(f)
PY
home
