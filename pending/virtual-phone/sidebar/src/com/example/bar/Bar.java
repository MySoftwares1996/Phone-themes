package com.example.bar;
import android.animation.ValueAnimator; import android.app.*; import android.content.*; import android.graphics.*; import android.os.*; import android.util.Log; import android.view.*;
/** Stands in for ColorOS's side bar (the owner's films of 30 Dec): a grey line at the right edge; pulled out, a bar with the recorder's red sign. It tells accessibility services nothing. */
public class Bar extends Activity {
  static View handle, bar; static Context c; static WindowManager wm; static float dp;
  static int px(float v) { return Math.round(v * dp); }
  static WindowManager.LayoutParams at(float x, float y, float w, float h, boolean outside) {
    WindowManager.LayoutParams l = new WindowManager.LayoutParams(px(w), px(h), WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | (outside ? WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH : 0), PixelFormat.TRANSLUCENT);
    l.gravity = Gravity.TOP | Gravity.LEFT; l.x = px(x); l.y = px(y); if (Build.VERSION.SDK_INT >= 30) l.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; return l;
  }
  static void sign(Canvas g, Paint p, float x, float y) {
    p.setColor(Color.rgb(234, 57, 46)); g.drawRoundRect(x - px(22), y - px(22), x + px(22), y + px(22), px(12), px(12), p);
    p.setColor(Color.WHITE); g.drawRoundRect(x - px(14), y - px(8), x + px(7), y + px(8), px(3), px(3), p); Path t = new Path(); t.moveTo(x + px(8.5f), y - px(3)); t.lineTo(x + px(14), y - px(6)); t.lineTo(x + px(14), y + px(6)); t.lineTo(x + px(8.5f), y + px(3)); t.close(); g.drawPath(t, p);
    p.setColor(Color.rgb(234, 57, 46)); g.drawCircle(x - px(3), y, px(2.6f), p);
  }
  static void close() { if (bar != null) { try { wm.removeView(bar); } catch (Exception e) {} bar = null; } }
  static void open() {
    close(); Log.i("RECFAKE", "BAR out");
    bar = new View(c) {
      final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
      @Override protected void onDraw(Canvas g) {
        p.setColor(0xF02B2D33); g.drawRoundRect(0, 0, getWidth(), getHeight(), px(24), px(24), p); int[] k = {0xFF3D7BF7, 0xFF35C26B, 0xFFF2A33A, 0xFF7E57F2, 0xFF22B8CF};
        for (int r = 0; r < 5; r++) for (int q = 0; q < 2; q++) { float x = px(36 + q * 69), y = px(45 + r * 70); if (r == 1 && q == 1) sign(g, p, x, y); else { p.setColor(k[(r * 2 + q) % 5]); g.drawRoundRect(x - px(22), y - px(22), x + px(22), y + px(22), px(12), px(12), p); } }
      }
      @Override public boolean onTouchEvent(MotionEvent e) {
        if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) { Log.i("RECFAKE", "BAR shut"); close(); return true; }
        if (e.getActionMasked() == MotionEvent.ACTION_UP) {
          boolean its = Math.hypot(e.getX() - px(105), e.getY() - px(115)) < px(26); Log.i("RECFAKE", its ? "BAR recorder pressed" : "BAR another pressed"); close();
          if (its) c.startActivity(new Intent().setClassName("com.oplus.screenrecorder", "com.example.bar.Rec").putExtra("do", "sign").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION));
        }
        return true;
      }
    };
    bar.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS); wm.addView(bar, at(197, 80, 146, 370, true)); bar.setTranslationX(px(170)); bar.animate().translationX(0).setDuration(260);
  }
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); c = getApplicationContext(); wm = c.getSystemService(WindowManager.class); dp = getResources().getDisplayMetrics().density;
    if (handle != null) try { wm.removeView(handle); } catch (Exception e) {}
    if (!getIntent().getBooleanExtra("off", false)) {
      final boolean light = getIntent().getBooleanExtra("dark", false);
      handle = new View(c) {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); float x0;
        @Override protected void onDraw(Canvas g) { p.setColor(light ? 0x99303030 : 0xB0D8D8DC); g.drawRoundRect(getWidth() - px(7), 0, getWidth() - px(3.5f), getHeight(), px(2), px(2), p); }
        @Override public boolean onTouchEvent(MotionEvent e) { if (e.getActionMasked() == MotionEvent.ACTION_DOWN) x0 = e.getRawX(); if (e.getActionMasked() == MotionEvent.ACTION_UP && x0 - e.getRawX() > px(40)) open(); return true; }
      };
      handle.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS); wm.addView(handle, at(344, 79, 16, 78, false));
    }
    finish();
  }
}
