package com.example.tiles;
import android.service.quicksettings.*; import android.util.Log;
/** Switches of their own in the phone's panel, as ColorOS has them: one press, and it is switched. Stock Android brings up a page for Wi-Fi and Bluetooth instead. */
abstract class Base extends TileService {
  abstract boolean is(); abstract void set(boolean on);
  void draw(boolean on) { Tile t = getQsTile(); if (t == null) return; t.setState(on ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE); t.updateTile(); }
  @Override public void onStartListening() { draw(is()); }
  @Override public void onClick() { boolean on = !is(); Log.i("TILES", getClass().getSimpleName() + " pressed, now " + (on ? "on" : "off")); set(on); draw(on); }
}
