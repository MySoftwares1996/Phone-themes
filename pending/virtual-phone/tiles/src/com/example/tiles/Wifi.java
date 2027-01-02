package com.example.tiles;
import android.net.wifi.WifiManager;
public class Wifi extends Base { WifiManager w() { return (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE); } boolean is() { return w().isWifiEnabled(); } void set(boolean on) { android.util.Log.i("TILES", "wifi " + w().setWifiEnabled(on)); } }
