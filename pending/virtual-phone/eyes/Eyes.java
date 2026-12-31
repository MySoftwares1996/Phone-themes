import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.UiAutomation;
import android.graphics.Rect;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.List;

/**
 * Reads what is on the screen by its names, again and again, without ending the launcher's own accessibility service (as `uiautomator dump`
 * does). Started with app_process; each line on the way in asks for one reading: "all" windows or the one in "front".
 */
public class Eyes {
  static StringBuilder out;
  static int count;

  static String clean(CharSequence s) { return s == null ? "" : s.toString().replace('\t', ' ').replace('\n', '¶').replace('\r', ' '); }

  static void walk(AccessibilityNodeInfo n, int depth) {
    if (n == null || count > 4000 || depth > 90) return;
    count++;
    Rect r = new Rect();
    n.getBoundsInScreen(r);
    String text = clean(n.getText()), desc = clean(n.getContentDescription()), hint = clean(n.getHintText());
    boolean says = text.length() + desc.length() + hint.length() > 0;
    if (n.isVisibleToUser() && (says || n.isClickable() || n.isCheckable() || n.isEditable() || n.isScrollable())) {
      String c = String.valueOf(n.getClassName());
      out.append("n\t").append(r.left).append('\t').append(r.top).append('\t').append(r.right).append('\t').append(r.bottom).append('\t')
        .append(n.isClickable() ? 'c' : '-').append(n.isLongClickable() ? 'l' : '-').append(n.isCheckable() ? (n.isChecked() ? 'X' : 'o') : '-').append(n.isSelected() ? 's' : '-')
        .append(n.isEnabled() ? '-' : 'd').append(n.isEditable() ? 'e' : '-').append(n.isScrollable() ? 'r' : '-').append('\t')
        .append(c.substring(c.lastIndexOf('.') + 1)).append('\t').append(clean(n.getStateDescription())).append('\t').append(desc).append('\t').append(text.isEmpty() ? hint : text).append('\n');
    }
    for (int i = 0, m = n.getChildCount(); i < m; i++) walk(n.getChild(i), depth + 1);
  }

  static void finger(UiAutomation ui, float x, float y) {
    long t = SystemClock.uptimeMillis();
    for (int k = 0; k < 2; k++) {
      MotionEvent e = MotionEvent.obtain(t, t + 40 * k, k == 0 ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_UP, x, y, 1, 1, 0, 1, 1, 0, 0);
      e.setSource(InputDevice.SOURCE_TOUCHSCREEN);
      ui.injectInputEvent(e, false);
      e.recycle();
    }
  }

  public static void main(String[] args) throws Exception {
    Looper.prepareMainLooper();
    HandlerThread thread = new HandlerThread("eyes");
    thread.start();
    Object link = Class.forName("android.app.UiAutomationConnection").getDeclaredConstructor().newInstance();
    UiAutomation ui = (UiAutomation) UiAutomation.class.getDeclaredConstructor(Looper.class, Class.forName("android.app.IUiAutomationConnection")).newInstance(thread.getLooper(), link);
    // Five seconds are too few for a phone this slow.
    UiAutomation.class.getDeclaredMethod("connectWithTimeout", int.class, long.class).invoke(ui, UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES, 90000L);
    AccessibilityServiceInfo info = ui.getServiceInfo();
    // As a screen reader sees it: not what is hidden from those (the home screen behind Settings).
    info.flags &= ~AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS;
    info.flags |= AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS | AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
    ui.setServiceInfo(info);
    System.out.println("ready");
    BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
    for (String line; (line = in.readLine()) != null; ) {
      long t0 = System.currentTimeMillis();
      out = new StringBuilder();
      count = 0;
      if (line.startsWith("tap ") || line.startsWith("type ")) {
        // Down and up in one go: a busy phone hears of a real finger's lifting late, and takes a tap for a press that is held.
        String[] a = line.split(" ", 3);
        if (a[0].equals("tap")) finger(ui, Float.parseFloat(a[1]), Float.parseFloat(a[2]));
        System.out.println("end\t0 ms\t0 nodes");
        System.out.flush();
        continue;
      }
      try {
        UiAutomation.class.getMethod("clearCache").invoke(ui);
      } catch (Throwable e) { /* not there */ }
      if (line.startsWith("front")) {
        AccessibilityNodeInfo root = ui.getRootInActiveWindow();
        out.append("w\t").append(root == null ? "none" : clean(root.getPackageName())).append('\n');
        walk(root, 0);
      } else {
        List<AccessibilityWindowInfo> windows = ui.getWindows();
        for (AccessibilityWindowInfo w : windows) {
          Rect r = new Rect();
          w.getBoundsInScreen(r);
          AccessibilityNodeInfo root = w.getRoot();
          out.append("w\t").append(root == null ? "" : clean(root.getPackageName())).append('\t').append(w.getType()).append('\t').append(w.isActive() ? "active" : "").append('\t').append(clean(w.getTitle())).append('\t').append(r.flattenToString()).append('\n');
          walk(root, 0);
        }
      }
      out.append("end\t").append(System.currentTimeMillis() - t0).append(" ms\t").append(count).append(" nodes");
      System.out.println(out);
      System.out.flush();
    }
    System.exit(0);
  }
}
