package com.example.pillbox;
import android.app.*; import android.content.*; import android.graphics.*; import android.media.*; import android.media.session.*; import android.os.*; import android.util.Log; import android.widget.RemoteViews;
/** Does what "am start-foreground-service --es do …" says: music, timers, downloads. Everything it was told to do by a button is logged. */
public class Box extends Service {
  MediaSession s; boolean on; int song = 1;
  NotificationManager nm() { return getSystemService(NotificationManager.class); }
  void say(String w) { Log.i("PillBox", w); }
  @Override public IBinder onBind(Intent i) { return null; }
  // A clock as other makers have it: it writes the time itself every second, and does not say that it goes on.
  final Handler h = new Handler(Looper.getMainLooper()); int left; String way = ""; boolean runs;
  final Runnable tick = new Runnable() { public void run() { if (!runs) return; write(); left += way.equals("swatch") ? 1 : -1; h.postDelayed(this, 1000); } };
  String time() { return String.format(java.util.Locale.ROOT, "%02d:%02d", left / 60, left % 60); }
  void write() {
    Notification.Builder b = note(way.equals("swatch") ? "Stopwatch" : way.equals("nameless") ? "Tea" : "Timer", time()).addAction(act(runs ? "Pause" : "Resume", runs ? "still" : "go"));
    if (way.equals("views")) {
      RemoteViews v = new RemoteViews("android", android.R.layout.simple_list_item_1);
      v.setTextViewText(android.R.id.text1, time());
      b.setContentTitle(null).setContentText(null).setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(v);
    }
    nm().notify(7, b.build());
  }
  void count(String how, int n) { h.removeCallbacks(tick); way = how; left = n; runs = true; tick.run(); }
  @Override public void onCreate() {
    nm().createNotificationChannel(new NotificationChannel("low", "Low", NotificationManager.IMPORTANCE_LOW));
    nm().createNotificationChannel(new NotificationChannel("mid", "Mid", NotificationManager.IMPORTANCE_DEFAULT));
    nm().createNotificationChannel(new NotificationChannel("min", "Min", NotificationManager.IMPORTANCE_MIN));
    nm().createNotificationChannel(new NotificationChannel("high", "High", NotificationManager.IMPORTANCE_HIGH));
    s = new MediaSession(this, "box");
    s.setCallback(new MediaSession.Callback() {
      @Override public void onPlay() { say("play"); on = true; tell(); }
      @Override public void onPause() { say("pause"); on = false; tell(); }
      @Override public void onSkipToNext() { say("next"); song++; tell(); }
      @Override public void onSkipToPrevious() { say("previous"); song--; tell(); }
      @Override public void onSeekTo(long at) { say("seek " + at); }
    });
  }
  Bitmap cover() { Bitmap b = Bitmap.createBitmap(300, 300, Bitmap.Config.ARGB_8888); b.eraseColor(song % 2 == 1 ? Color.rgb(230, 60, 40) : Color.rgb(40, 120, 230)); return b; }
  void tell() {
    s.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, "Song " + song).putString(MediaMetadata.METADATA_KEY_ARTIST, "Box Band")
      .putLong(MediaMetadata.METADATA_KEY_DURATION, 200000).putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cover()).build());
    s.setPlaybackState(new PlaybackState.Builder().setState(on ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, 42000, 1f)
      .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO).build());
    s.setActive(true);
    startForeground(1, new Notification.Builder(this, "low").setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Song " + song).setContentText("Box Band")
      .setStyle(new Notification.MediaStyle().setMediaSession(s.getSessionToken())).build());
  }
  Notification.Builder note(String title, String text) { return new Notification.Builder(this, "mid").setSmallIcon(android.R.drawable.stat_sys_download).setContentTitle(title).setContentText(text).setOnlyAlertOnce(true); }
  PendingIntent press(String what) { return PendingIntent.getForegroundService(this, what.hashCode(), new Intent(this, Box.class).setAction(what).putExtra("do", what).putExtra("pressed", true), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
  Notification.Action act(String name, String what) { return new Notification.Action.Builder(null, name, press(what)).build(); }
  @Override public int onStartCommand(Intent i, int f, int id) {
    if (i == null) { stopSelf(); return START_NOT_STICKY; }
    String what = i.getStringExtra("do"); int n = Integer.parseInt(i.hasExtra("n") ? i.getStringExtra("n") : "0");
    if (i.getBooleanExtra("pressed", false)) say("pressed " + what);
    // Always in the foreground first, as Android asks.
    if (!what.equals("play")) tell(); 
    switch (what) {
      case "play": on = true; tell(); break;
      case "pause": on = false; tell(); break;
      case "next": song++; tell(); break;
      case "timer": nm().notify(2, note("Tea", "Timer").setCategory(Notification.CATEGORY_ALARM).setOngoing(true).setWhen(System.currentTimeMillis() + n * 1000L).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
        .addAction(act("Cancel timer", "timeroff")).addAction(act("Add a minute", "more")).build()); break;
      case "timeroff": nm().cancel(2); break;
      case "more": break;
      case "load": nm().notify(3, note("film.mp4", n + "%").setOngoing(true).setProgress(100, n, false).setCategory(Notification.CATEGORY_PROGRESS).build()); break;
      case "loaded": nm().notify(3, note("film.mp4", "Downloaded").build()); break;
      case "food": nm().notify(4, note("Your order is on the way", "Arriving in " + n + " min").setOngoing(true).build()); break;
      case "score": nm().notify(5, note("IND vs AUS", "IND 187/4 (18.2 ov)").setOngoing(true).build()); break;
      case "words": case "views": case "nameless": case "swatch": count(what, n); break;
      case "still": runs = false; left += way.equals("swatch") ? -1 : 1; write(); break;
      case "go": count(way, left); break;
      case "stop": runs = false; for (int k = 7; k < 13; k++) nm().cancel(k); break;
      case "alarm": nm().notify(8, note("Upcoming alarm", "07:00").build()); nm().notify(9, note("Alarm", "Tue 7:00 AM").setOngoing(true).build()); break;
      case "offer": nm().notify(10, note("Sale ends soon", "Order now: 50% off, 10:00 left").setWhen(System.currentTimeMillis() + n * 1000L).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true).build()); break;
      case "min": nm().notify(11, new Notification.Builder(this, "min").setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle("Quiet timer").setOngoing(true)
        .setWhen(System.currentTimeMillis() + n * 1000L).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true).build()); break;
      case "head": nm().notify(12, note("Timer", "Head only").setGroup("g").setGroupSummary(true).setWhen(System.currentTimeMillis() + n * 1000L).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true).build()); break;
      case "way": nm().notify(8, note("200 m", "Turn left onto MG Road").setOngoing(true).setCategory(Notification.CATEGORY_NAVIGATION).build()); break;
      // As the recorder of a ColorOS phone: a sign that is one whole picture, a long sentence, no button.
      case "solid": { Bitmap b = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888); b.eraseColor(0xffffffff);
        nm().notify(9, note("\u201cScreen recording\u201d is running in the background", "Recording\u2026").setSmallIcon(android.graphics.drawable.Icon.createWithBitmap(b)).setOngoing(true).setWhen(System.currentTimeMillis() - n * 1000L).setShowWhen(true).setUsesChronometer(true).build()); break; }
      // An app's sign: a white block, a coloured picture, nothing at all.
      case "blank": case "colour": case "none": { Bitmap b = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888); if (what.equals("blank")) b.eraseColor(0xffffffff);
        if (what.equals("colour")) { Canvas c = new Canvas(b); Paint q = new Paint(1); q.setColor(0xffe8453c); c.drawCircle(48, 48, 46, q); q.setColor(0xffffffff); c.drawRect(30, 42, 66, 54, q); }
        nm().notify(20 + what.length(), note("Message with " + what, "Hello").setSmallIcon(android.graphics.drawable.Icon.createWithBitmap(b)).setOngoing(n > 0).setProgress(n > 0 ? 100 : 0, n, false).build()); break; }
      case "record": nm().notify(9, note("Recording", "Voice note").setOngoing(true).setWhen(System.currentTimeMillis() - n * 1000L).setShowWhen(true).setUsesChronometer(true).build()); break;
      case "call": { Person who = new Person.Builder().setName("Asha").build();
        nm().notify(10, new Notification.Builder(this, "mid").setSmallIcon(android.R.drawable.sym_action_call).setOngoing(true).setCategory(Notification.CATEGORY_CALL).setContentTitle("Asha").setContentText("Ongoing call")
          .setWhen(System.currentTimeMillis() - n * 1000L).setShowWhen(true).setUsesChronometer(true).addAction(act("Hang up", "stop")).build()); break; }
      // A banner that stays, as while a call rings.
      case "ring": nm().notify(14, new Notification.Builder(this, "high").setSmallIcon(android.R.drawable.sym_action_call).setOngoing(true).setCategory(Notification.CATEGORY_CALL).setContentTitle("Asha").setContentText("Incoming call")
          .setFullScreenIntent(PendingIntent.getActivity(this, 5, new Intent(this, Front.class), PendingIntent.FLAG_IMMUTABLE), true).addAction(act("Answer", "ringoff")).build()); break;
      case "ringoff": nm().cancel(14); break;
      case "plain": nm().notify(6, note("Hello", "Opens a yellow page").setAutoCancel(true).setContentIntent(PendingIntent.getActivity(this, 7, new Intent(this, Front.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK), PendingIntent.FLAG_IMMUTABLE)).build()); break;
      case "clear": runs = false; nm().cancelAll(); on = false; s.setActive(false); stopForeground(true); stopSelf(); break;
    }
    return START_NOT_STICKY;
  }
  @Override public void onDestroy() { s.release(); }
}
