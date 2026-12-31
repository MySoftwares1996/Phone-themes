package com.example.films;
import android.app.Activity; import android.app.PictureInPictureParams; import android.content.Intent; import android.content.res.Configuration; import android.graphics.*; import android.os.*; import android.util.Log; import android.util.Rational; import android.view.*;
/** A film on the whole screen, lying on its side. It goes into a small window of its own as the well-known ones do: "hint" when the person leaves it, "auto" by Android itself, "pause" whenever it is paused, "none" never. */
public class Player extends Activity {
  String mode = "hint";
  static void say(String s) { Log.i("Films", s); }
  PictureInPictureParams params(boolean auto) { PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9)); if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(auto); return b.build(); }
  void take(Intent i) { String m = i.getStringExtra("mode"); if (m != null) mode = m; setPictureInPictureParams(params(mode.equals("auto"))); say("mode " + mode); }
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    View v = new View(this) {
      final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
      @Override protected void onDraw(Canvas c) {
        c.drawColor(Color.rgb(190, 30, 40)); p.setColor(Color.rgb(250, 210, 40)); float w = getWidth(), h = getHeight(); float at = (SystemClock.uptimeMillis() % 8000) / 8000f; c.drawRect(at * w * .8f, h * .8f, at * w * .8f + w * .2f, h * .86f, p);
        p.setColor(Color.WHITE); p.setTextSize(h / 6); p.setTextAlign(Paint.Align.CENTER); c.drawText("Film " + mode, w / 2, h * .55f, p); postInvalidateDelayed(500);
      }
    };
    getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    setContentView(v); take(getIntent());
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); }
  void full() { if (Build.VERSION.SDK_INT >= 30) { getWindow().setDecorFitsSystemWindows(false); WindowInsetsController c = getWindow().getInsetsController(); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsets.Type.systemBars()); } }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); say("focus " + f); if (f) full(); }
  void small(String by) { boolean ok = false; try { ok = enterPictureInPictureMode(params(false)); } catch (Exception e) { say("small: " + e); } say("small by " + by + ": " + ok); }
  @Override protected void onUserLeaveHint() { super.onUserLeaveHint(); say("leaves"); if (mode.equals("hint")) small("hint"); }
  @Override protected void onPause() { super.onPause(); say("pause"); if (mode.equals("pause") && !isInPictureInPictureMode()) small("pause"); }
  @Override protected void onResume() { super.onResume(); say("resume"); }
  @Override protected void onStop() { super.onStop(); say("stop"); }
  @Override public void onPictureInPictureModeChanged(boolean in, Configuration c) { super.onPictureInPictureModeChanged(in, c); say("is small " + in); }
  @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); say("size " + c.screenWidthDp + "x" + c.screenHeightDp); }
}
