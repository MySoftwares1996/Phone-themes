package com.example.pillbox;
import android.app.Activity; import android.graphics.Color; import android.os.Bundle; import android.view.*; import android.widget.TextView;
/** A white page whose top is bright yellow: whatever covers the status bar must look like it. */
public class Front extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setStatusBarColor(Color.rgb(255, 210, 60));
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    TextView t = new TextView(this); t.setText("Pill Box page"); t.setTextSize(28); t.setGravity(Gravity.CENTER); t.setBackgroundColor(Color.rgb(255, 210, 60));
    setContentView(t);
  }
}
