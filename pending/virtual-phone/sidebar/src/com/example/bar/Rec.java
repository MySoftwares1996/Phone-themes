package com.example.bar;
import android.app.*; import android.content.*; import android.graphics.*; import android.os.*; import android.util.Log; import android.view.*;
/** Its recorder: a notification without buttons; the sign in the side bar starts it, and calls up its card with Pause and Stop while it goes. */
public class Rec extends Activity {
  static View card; static boolean goes, paused; static final Handler main = new Handler(Looper.getMainLooper());
  static void shut() { if (card != null) { try { Bar.wm.removeView(card); } catch (Exception e) {} card = null; } }
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); final Context c = getApplicationContext(); Bar.c = c; Bar.wm = c.getSystemService(WindowManager.class); Bar.dp = getResources().getDisplayMetrics().density; final NotificationManager nm = c.getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("r", "Recording", NotificationManager.IMPORTANCE_LOW)); String what = getIntent().getStringExtra("do");
    if ("off".equals(what)) { goes = false; nm.cancel(1); shut(); }
    else if (!goes) {
      goes = true; paused = false; Log.i("RECFAKE", "RECORDING");
      nm.notify(1, new Notification.Builder(c, "r").setSmallIcon(android.R.drawable.presence_video_online).setContentTitle("Recording screen").setContentText("Tap the side bar for its card").setOngoing(true).setShowWhen(true).setWhen(System.currentTimeMillis()).setUsesChronometer(true).build());
    } else {
      shut(); Log.i("RECFAKE", "CARD");
      card = new View(c) {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        @Override protected void onDraw(Canvas g) { p.setColor(0xF0101012); g.drawRoundRect(0, 0, getWidth(), getHeight(), Bar.px(30), Bar.px(30), p); p.setColor(0xFF3A3A3E); g.drawCircle(Bar.px(255 - 150), Bar.px(34), Bar.px(20), p); p.setColor(Color.rgb(234, 57, 46)); g.drawCircle(Bar.px(312 - 150), Bar.px(34), Bar.px(20), p); }
        @Override public boolean onTouchEvent(MotionEvent e) {
          if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) { Log.i("RECFAKE", "CARD shut"); shut(); return true; }
          if (e.getActionMasked() != MotionEvent.ACTION_UP) return true;
          if (Math.hypot(e.getX() - Bar.px(162), e.getY() - Bar.px(34)) < Bar.px(24)) { Log.i("RECFAKE", "STOPPED"); shut(); main.postDelayed(() -> { goes = false; nm.cancel(1); Log.i("RECFAKE", "SAVED"); }, 800); }
          else if (Math.hypot(e.getX() - Bar.px(105), e.getY() - Bar.px(34)) < Bar.px(24)) { paused = !paused; Log.i("RECFAKE", paused ? "PAUSED" : "GOES ON"); }
          else Log.i("RECFAKE", "CARD missed at " + e.getRawX() / Bar.dp + "," + e.getRawY() / Bar.dp);
          return true;
        }
      };
      card.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS); Bar.wm.addView(card, Bar.at(150, 84, 202, 68, true));
    }
    finish();
  }
}
