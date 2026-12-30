package com.probe.screenrecorder;
import android.app.*; import android.content.*; import android.graphics.*; import android.os.*; import android.util.Log; import android.view.*; import android.widget.*;
/** Stands in for a phone's own recorder: a floating capsule that opens into Pause and Stop, and a notification without buttons. */
public class Rec extends Activity {
  static LinearLayout bar; static boolean paused;
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); boolean capsule = getIntent().getBooleanExtra("capsule", true); final Context c = getApplicationContext(); final WindowManager wm = c.getSystemService(WindowManager.class); final NotificationManager nm = c.getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("r", "Recording", NotificationManager.IMPORTANCE_LOW));
    nm.notify(1, new Notification.Builder(c, "r").setSmallIcon(android.R.drawable.presence_video_online).setContentTitle("\u201cScreen recording\u201d is running in the background").setContentText("Recording\u2026").setOngoing(true).setShowWhen(true).setWhen(System.currentTimeMillis()).build());
    if (bar != null) try { wm.removeView(bar); } catch (Exception e) {}
    bar = new LinearLayout(c); bar.setBackgroundColor(0xE0202024); paused = false;
    final Button time = new Button(c); time.setText("00:12"); final ImageButton p = new ImageButton(c), s = new ImageButton(c);
    p.setImageResource(android.R.drawable.ic_media_pause); p.setContentDescription("Pause"); s.setImageResource(android.R.drawable.ic_delete); s.setContentDescription("Stop recording");
    p.setOnClickListener(v -> { paused = !paused; p.setContentDescription(paused ? "Resume" : "Pause"); Log.i("RECFAKE", paused ? "PAUSED" : "GOES ON"); });
    s.setOnClickListener(v -> { Log.i("RECFAKE", "STOPPED and saved"); nm.cancel(1); wm.removeView(bar); bar = null; });
    time.setOnClickListener(v -> { int now = p.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE; p.setVisibility(now); s.setVisibility(now); });
    bar.addView(time); bar.addView(p); bar.addView(s); if (capsule) { p.setVisibility(View.GONE); s.setVisibility(View.GONE); }
    WindowManager.LayoutParams l = new WindowManager.LayoutParams(-2, -2, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
    l.gravity = Gravity.RIGHT | Gravity.CENTER_VERTICAL; wm.addView(bar, l); Log.i("RECFAKE", "RECORDING"); finish();
  }
}
