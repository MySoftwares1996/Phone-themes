package com.example.pillbox;
import android.app.Activity; import android.graphics.Color; import android.os.Bundle; import android.view.*; import android.widget.TextView;
/** A full screen film: no status bar at all. */
public class Film extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    TextView t = new TextView(this); t.setText("Film"); t.setTextColor(Color.WHITE); t.setGravity(Gravity.CENTER); t.setBackgroundColor(Color.rgb(10, 60, 130));
    getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    setContentView(t);
    if (android.os.Build.VERSION.SDK_INT >= 30) { getWindow().setDecorFitsSystemWindows(false); getWindow().getInsetsController().hide(WindowInsets.Type.systemBars()); }
  }
}
