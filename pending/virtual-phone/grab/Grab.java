import android.accessibilityservice.AccessibilityService;
import android.app.UiAutomation;
import android.graphics.Point;
import android.hardware.input.InputManagerGlobal;
import android.os.*;
import android.view.*;

/**
 * A stand-in for a phone maker's own swipes at the foot of the screen (ColorOS, by the owner's film of 30 Dec, 2:00 pm): a finger that
 * comes down in the lowest strip is taken away from every window, resting it opens the phone's own list of recent apps about 0.4 s
 * later, and a flick goes home. Run as root with app_process: Grab [low dp] [taken after dp] [rest ms].
 */
public class Grab {
  static float dp = 3;
  static int low = 24, after = 0, rest = 400;
  static UiAutomation ui;
  static final Handler main = new Handler(Looper.getMainLooper() == null ? prepare() : Looper.getMainLooper());
  static Looper prepare() { Looper.prepareMainLooper(); return Looper.getMainLooper(); }
  static void say(String s) { android.util.Log.i("Grab", s); System.out.println(s); System.out.flush(); }

  /** The phone's own list, started as a page: Android's own action for it was heard by this phone's launcher only now and then. */
  static void list() {
    new Thread(() -> {
      try {
        int r = Runtime.getRuntime().exec(new String[] {"cmd", "activity", "start-activity", "-n", "com.google.android.apps.nexuslauncher/com.android.quickstep.RecentsActivity"}).waitFor();
        say("own list asked for: " + r);
      } catch (Exception e) { say("own list: " + e); }
    }).start();
  }

  static class Ears extends InputEventReceiver {
    final InputMonitor monitor;
    boolean mine, taken, done;
    float x0, y0, x, y, restX, restY;
    long at, restAt;
    Ears(InputMonitor m) { super(m.getInputChannel(), Looper.getMainLooper()); monitor = m; }

    final Runnable rested = new Runnable() { public void run() {
      if (!mine || !taken || done || y0 - y < 60 * dp) return;
      done = true;
      say("recents, finger at " + (int) ((y0 - y) / dp) + " dp");
      list();
    } };

    @Override public void onInputEvent(InputEvent event) {
      try {
        if (!(event instanceof MotionEvent)) return;
        MotionEvent e = (MotionEvent) event;
        x = e.getRawX(); y = e.getRawY();
        switch (e.getActionMasked()) {
          case MotionEvent.ACTION_DOWN: {
            Point size = new Point();
            DisplayInfoOf.size(size);
            mine = y >= size.y - low * dp; taken = false; done = false; x0 = x; y0 = y; at = e.getEventTime(); restX = x; restY = y; restAt = at;
            if (mine && after == 0) { monitor.pilferPointers(); taken = true; say("taken at once"); }
            break;
          }
          case MotionEvent.ACTION_MOVE:
            if (!mine) break;
            if (!taken && Math.hypot(x - x0, y - y0) >= after * dp) { monitor.pilferPointers(); taken = true; say("taken after " + after + " dp"); }
            if (Math.hypot(x - restX, y - restY) > 6 * dp) { restX = x; restY = y; restAt = e.getEventTime(); main.removeCallbacks(rested); main.postDelayed(rested, rest); }
            break;
          case MotionEvent.ACTION_UP:
            main.removeCallbacks(rested);
            if (mine && taken && !done && y0 - y > 40 * dp) {
              done = true;
              float speed = (y0 - y) / dp / Math.max(1, e.getEventTime() - at) * 1000;
              boolean flick = e.getEventTime() - restAt < 90;
              say((flick ? "home" : "recents at the end") + ", " + (int) speed + " dp/s");
              if (flick) ui.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME); else list();
            }
            mine = false;
            break;
          case MotionEvent.ACTION_CANCEL:
            main.removeCallbacks(rested); if (mine) say("cancelled"); mine = false;
        }
      } finally { finishInputEvent(event, true); }
    }
  }

  static class DisplayInfoOf {
    static void size(Point out) throws RuntimeException {
      try {
        Object g = Class.forName("android.hardware.display.DisplayManagerGlobal").getMethod("getInstance").invoke(null);
        Object i = g.getClass().getMethod("getDisplayInfo", int.class).invoke(g, 0);
        out.x = i.getClass().getField("logicalWidth").getInt(i); out.y = i.getClass().getField("logicalHeight").getInt(i);
        dp = i.getClass().getField("logicalDensityDpi").getInt(i) / 160f;
      } catch (Exception e) { throw new RuntimeException(e); }
    }
  }

  public static void main(String[] a) throws Exception {
    if (Looper.getMainLooper() == null) Looper.prepareMainLooper();
    if (a.length > 0) low = Integer.parseInt(a[0]);
    if (a.length > 1) after = Integer.parseInt(a[1]);
    if (a.length > 2) rest = Integer.parseInt(a[2]);
    HandlerThread thread = new HandlerThread("grab"); thread.start();
    Object link = Class.forName("android.app.UiAutomationConnection").getDeclaredConstructor().newInstance();
    ui = (UiAutomation) UiAutomation.class.getDeclaredConstructor(Looper.class, Class.forName("android.app.IUiAutomationConnection")).newInstance(thread.getLooper(), link);
    UiAutomation.class.getDeclaredMethod("connect", int.class).invoke(ui, UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES);
    new Ears(InputManagerGlobal.getInstance().monitorGestureInput("grab", 0));
    say("ready: the lowest " + low + " dp, after " + after + " dp, rest " + rest + " ms");
    Looper.loop();
  }
}
