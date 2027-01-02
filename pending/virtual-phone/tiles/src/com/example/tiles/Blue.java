package com.example.tiles;
import android.bluetooth.BluetoothAdapter;
public class Blue extends Base { boolean is() { BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter(); return a != null && a.isEnabled(); } void set(boolean on) { BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter(); if (a != null) android.util.Log.i("TILES", "bluetooth " + (on ? a.enable() : a.disable())); } }
