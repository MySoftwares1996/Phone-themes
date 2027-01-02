package com.example.tiles;
import android.provider.Settings;
public class Data extends Base { boolean is() { return Settings.Global.getInt(getContentResolver(), "mobile_data", 1) != 0; } void set(boolean on) {} }
