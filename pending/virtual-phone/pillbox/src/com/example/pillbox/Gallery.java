package com.example.pillbox;
import android.app.Activity; import android.content.*; import android.net.Uri; import android.os.Bundle; import android.util.Log; import android.widget.*;
/** A gallery for tests: a button gives one photo, three, or none. Shots.java draws them. */
public class Gallery extends Activity {
  @Override public void onCreate(Bundle b) {
    super.onCreate(b);
    Log.i("PillBox", "gallery " + getIntent().getAction() + " many " + getIntent().getBooleanExtra(Intent.EXTRA_ALLOW_MULTIPLE, false));
    LinearLayout l = new LinearLayout(this); l.setOrientation(1); l.setPadding(60, 260, 60, 60);
    String[][] ways = {{"One wide photo", "wide"}, {"One tall photo", "tall"}, {"One face at the side", "face"}, {"Three photos", "tall", "wide", "face"}, {"A broken photo", "broken"}, {"None", ""}};
    for (String[] w : ways) {
      Button q = new Button(this); q.setText(w[0]); q.setAllCaps(false);
      q.setOnClickListener(v -> give(w));
      l.addView(q, new LinearLayout.LayoutParams(-1, 180));
    }
    setContentView(l);
  }
  void give(String[] w) {
    if (w[1].isEmpty()) { setResult(RESULT_CANCELED); finish(); return; }
    Intent r = new Intent().addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); ClipData c = null;
    for (int i = 1; i < w.length; i++) {
      Uri u = Uri.parse("content://" + getPackageName() + ".shots/" + w[i]);
      if (c == null) c = ClipData.newUri(getContentResolver(), "photo", u); else c.addItem(new ClipData.Item(u));
      if (w.length == 2) r.setData(u);
    }
    r.setClipData(c); setResult(RESULT_OK, r); finish();
  }
}
