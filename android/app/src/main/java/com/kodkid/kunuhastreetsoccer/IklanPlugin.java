package com.kodkid.kunuhastreetsoccer;

import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

/**
 * Iklan layar penuh AdMob setelah pertandingan. Dimuat lebih dulu di latar supaya langsung tampil; kalau belum ada
 * (misalnya tanpa internet), permainan lanjut tanpa iklan. Pasangannya di JavaScript: client/app.js
 */
@CapacitorPlugin(name = "Iklan")
public class IklanPlugin extends Plugin {

    private static final long BASI = 55 * 60 * 1000L; // iklan yang sudah dimuat hangus setelah satu jam

    private InterstitialAd iklan;
    private long dimuat;
    private boolean memuat = false;
    private boolean ditanya = false; // persetujuan sudah diurus sejak aplikasi dibuka
    private boolean mulai = false;

    @PluginMethod
    public void siapkan(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (ditanya) {
                muat();
                jawab(call);
                return;
            }
            // Eropa, Inggris, dan beberapa wilayah lain wajib bertanya dulu. Di tempat lain formulirnya tidak muncul.
            ConsentInformation izin = UserMessagingPlatform.getConsentInformation(getContext());
            izin.requestConsentInfoUpdate(
                getActivity(),
                new ConsentRequestParameters.Builder().build(),
                () -> {
                    ditanya = true;
                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(getActivity(), (galat) -> {
                        muat();
                        jawab(call);
                    });
                },
                (galat) -> { // tanpa internet: pakai jawaban dari sesi sebelumnya, dicoba lagi di pertandingan berikutnya
                    muat();
                    jawab(call);
                }
            );
        });
    }

    private void jawab(PluginCall call) {
        JSObject r = new JSObject();
        r.put("privasi", UserMessagingPlatform.getConsentInformation(getContext()).getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED);
        call.resolve(r);
    }

    private void muat() {
        if (memuat || (iklan != null && SystemClock.elapsedRealtime() - dimuat < BASI)) return;
        if (!UserMessagingPlatform.getConsentInformation(getContext()).canRequestAds()) return;
        iklan = null;
        memuat = true;
        if (mulai) {
            minta();
            return;
        }
        mulai = true;
        new Thread(() -> MobileAds.initialize(getContext(), (status) -> getActivity().runOnUiThread(this::minta))).start();
    }

    private void minta() {
        InterstitialAd.load(getContext(), BuildConfig.UNIT_IKLAN, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(InterstitialAd ad) {
                memuat = false;
                iklan = ad;
                dimuat = SystemClock.elapsedRealtime();
            }

            @Override
            public void onAdFailedToLoad(LoadAdError galat) {
                memuat = false; // dicoba lagi di pertandingan berikutnya
            }
        });
    }

    /** Jawabannya dikirim setelah iklan ditutup (atau langsung kalau tidak ada), supaya pertandingan berikutnya tidak tertutup iklan. */
    @PluginMethod
    public void tampil(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            InterstitialAd ad = iklan;
            iklan = null;
            if (ad == null || SystemClock.elapsedRealtime() - dimuat >= BASI) {
                muat();
                call.resolve();
            } else {
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override
                    public void onAdDismissedFullScreenContent() {
                        muat();
                        call.resolve();
                    }

                    @Override
                    public void onAdFailedToShowFullScreenContent(AdError galat) {
                        muat();
                        call.resolve();
                    }
                });
                ad.show(getActivity());
            }
        });
    }

    /** Pemain di wilayah yang mewajibkannya boleh mengubah jawaban soal iklan kapan saja. */
    @PluginMethod
    public void privasi(PluginCall call) {
        getActivity().runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(getActivity(), (galat) -> call.resolve()));
    }
}
