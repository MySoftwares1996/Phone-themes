package com.example.pillbox;
import android.content.*; import android.database.*; import android.graphics.*; import android.net.Uri; import android.os.ParcelFileDescriptor; import java.io.*;
/** The photos of the test gallery, drawn when they are asked for: a grid with its squares numbered, so that a cut can be read off; a face far to the right. */
public class Shots extends ContentProvider {
  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return "image/jpeg"; }
  Bitmap draw(String what) {
    int w = what.equals("tall") ? 1500 : 4000, h = what.equals("tall") ? 3300 : 2250;
    Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); Canvas c = new Canvas(b); Paint p = new Paint(1);
    p.setShader(new LinearGradient(0, 0, w, h, what.equals("wide") ? 0xff1d6fd8 : what.equals("tall") ? 0xff157a4a : 0xffc9b29a, what.equals("wide") ? 0xff7ad0ff : what.equals("tall") ? 0xffd8e06a : 0xff8d7a66, Shader.TileMode.CLAMP)); c.drawPaint(p); p.setShader(null);
    if (!what.equals("face")) {
      p.setTextSize(120); p.setTextAlign(Paint.Align.CENTER); int q = 250;
      for (int y = 0; y < h / q; y++) for (int x = 0; x < w / q; x++) {
        p.setColor((x + y) % 2 == 0 ? 0x33ffffff : 0x22000000); c.drawRect(x * q, y * q, (x + 1) * q, (y + 1) * q, p);
        p.setColor(0xffffffff); c.drawText(((char) ('A' + x)) + "" + (y + 1), x * q + q / 2f, y * q + q / 2f + 40, p);
      }
    } else face(c, p, w * .82f, h * .42f, 330);
    return b;
  }
  /** Drawn softly, as a photo of one: what the phone looks for is two dark eyes in a light oval. */
  void face(Canvas c, Paint p, float x, float y, float r) {
    p.setColor(0xff3a2a20); c.drawOval(x - r * 1.02f, y - r * 1.45f, x + r * 1.02f, y + r * .7f, p);
    p.setShader(new RadialGradient(x, y, r * 1.5f, 0xfff0c8a8, 0xffb98868, Shader.TileMode.CLAMP)); c.drawOval(x - r * .82f, y - r * 1.1f, x + r * .82f, y + r * 1.2f, p); p.setShader(null);
    p.setMaskFilter(new BlurMaskFilter(r * .05f, BlurMaskFilter.Blur.NORMAL));
    for (int s = -1; s < 2; s += 2) {
      p.setColor(0xff4a3020); c.drawRoundRect(x + s * r * .36f - r * .2f, y - r * .36f, x + s * r * .36f + r * .2f, y - r * .28f, 20, 20, p);
      p.setColor(0xfff6efe8); c.drawOval(x + s * r * .36f - r * .17f, y - r * .17f, x + s * r * .36f + r * .17f, y + r * .03f, p);
      p.setColor(0xff20140c); c.drawCircle(x + s * r * .36f, y - r * .07f, r * .085f, p);
    }
    p.setColor(0xffa87458); c.drawOval(x - r * .12f, y + r * .3f, x + r * .12f, y + r * .42f, p);
    p.setColor(0xff9c3f3a); c.drawOval(x - r * .28f, y + r * .62f, x + r * .28f, y + r * .76f, p); p.setMaskFilter(null);
    p.setColor(0xff2d4f86); c.drawOval(x - r * 1.9f, y + r * 1.35f, x + r * 1.9f, y + r * 4.5f, p);
  }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    String what = u.getLastPathSegment(); File f = new File(getContext().getCacheDir(), what + ".jpg");
    try (OutputStream o = new FileOutputStream(f)) { if (what.equals("broken")) o.write("no picture".getBytes()); else draw(what).compress(Bitmap.CompressFormat.JPEG, 90, o); } catch (IOException e) { throw new FileNotFoundException(e.toString()); }
    return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public Cursor query(Uri u, String[] a, String b, String[] c, String d) { MatrixCursor m = new MatrixCursor(new String[]{"_display_name", "_size"}); m.addRow(new Object[]{u.getLastPathSegment() + ".jpg", 0}); return m; }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int delete(Uri u, String a, String[] b) { return 0; }
  @Override public int update(Uri u, ContentValues v, String a, String[] b) { return 0; }
}
