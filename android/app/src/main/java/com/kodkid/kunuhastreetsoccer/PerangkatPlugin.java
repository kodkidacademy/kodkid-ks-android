package com.kodkid.kunuhastreetsoccer;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.telephony.TelephonyManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.Locale;
import java.util.TimeZone;

/** Hal-hal yang tidak bisa dilakukan WebView sendiri. Pasangannya di JavaScript: client/app.js */
@CapacitorPlugin(name = "Perangkat")
public class PerangkatPlugin extends Plugin {

    private TextToSpeech tts;
    private boolean siap = false;
    private String bahasa = "";

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), (status) -> {
            if (status != TextToSpeech.SUCCESS) return;
            siap = true;
        });
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
    }

    /** IP lokal HP ini di WiFi dan hotspot, supaya pemain lain bisa tersambung langsung. */
    @PluginMethod
    public void alamat(PluginCall call) {
        JSArray ip = new JSArray();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback() || n.isPointToPoint() || n.getName().matches("(rmnet|ccmni|pdp|tun|ppp|v4-|clat|dummy).*")) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) ip.put(a.getHostAddress());
            }
        } catch (Exception e) {
            // daftar jaringan tidak bisa dibaca: WebRTC tetap mencoba dengan alamat yang ditemukannya sendiri
        }
        JSObject r = new JSObject();
        r.put("ip", ip);
        call.resolve(r);
    }

    /** Negara pemain (dua huruf, misalnya "id") untuk bahasa awal: kartu SIM, jaringan seluler, zona waktu, lalu wilayah HP. Tidak butuh izin. */
    @PluginMethod
    public void negara(PluginCall call) {
        String n = "";
        try {
            TelephonyManager t = (TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
            if (t != null) {
                n = t.getSimCountryIso();
                if (n == null || n.isEmpty()) n = t.getNetworkCountryIso();
            }
        } catch (Exception e) {
            // perangkat tanpa telepon, misalnya tablet WiFi
        }
        if (n == null || n.isEmpty()) n = TimeZone.getDefault().getID().matches("Asia/(Jakarta|Pontianak|Makassar|Ujung_Pandang|Jayapura)") ? "id" : Locale.getDefault().getCountry();
        JSObject r = new JSObject();
        r.put("negara", n.toLowerCase(Locale.ROOT));
        call.resolve(r);
    }

    @PluginMethod
    public void bagi(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
        getActivity().startActivity(Intent.createChooser(i, null));
        call.resolve();
    }

    /** Komentator: memakai suara bahasa Indonesia atau Inggris bawaan HP. */
    @PluginMethod
    public void bicara(PluginCall call) {
        if (siap && pakai(call.getString("lang", "id"))) {
            Bundle b = new Bundle();
            b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, call.getFloat("vol", 1f));
            tts.setSpeechRate(call.getFloat("rate", 1f));
            tts.setPitch(call.getFloat("pitch", 1f));
            tts.speak(call.getString("text", ""), Boolean.TRUE.equals(call.getBoolean("now", false)) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, b, "ks");
        }
        call.resolve();
    }

    private boolean pakai(String l) {
        if (l.equals(bahasa)) return true;
        int hasil = tts.setLanguage(l.equals("en") ? Locale.US : new Locale("id", "ID"));
        if (hasil == TextToSpeech.LANG_MISSING_DATA || hasil == TextToSpeech.LANG_NOT_SUPPORTED) return false;
        bahasa = l;
        return true;
    }

    @PluginMethod
    public void diam(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve();
    }
}
