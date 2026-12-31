package com.example.pillbox;
import android.app.Activity; import android.graphics.Color; import android.os.*; import android.view.*; import android.widget.*;
/** A clock's stopwatch as ColorOS has it: the time runs on the page, and no notification tells of it. */
public class Watch extends Activity {
  final Handler h = new Handler(Looper.getMainLooper()); long from = -1, held = 0; TextView t; Button b;
  long now() { return from < 0 ? held : held + SystemClock.elapsedRealtime() - from; }
  final Runnable tick = new Runnable() { public void run() { long n = now(); t.setText(String.format(java.util.Locale.ROOT, "%02d:%02d.%02d", n / 60000, n / 1000 % 60, n / 10 % 100)); if (from >= 0) h.postDelayed(this, 100); } };
  void press() { if (from < 0) from = SystemClock.elapsedRealtime(); else { held = now(); from = -1; } b.setText(from < 0 ? "Go on" : "Stop"); h.removeCallbacks(tick); tick.run(); }
  @Override protected void onCreate(Bundle x) {
    super.onCreate(x); LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setBackgroundColor(Color.WHITE);
    TextView head = new TextView(this); head.setText("Stopwatch"); head.setTextSize(22); head.setSelected(true); t = new TextView(this); t.setTextSize(54); t.setTextColor(Color.BLACK); b = new Button(this); b.setOnClickListener(v -> press());
    l.addView(head); l.addView(t); l.addView(b); setContentView(l); press();
  }
}
