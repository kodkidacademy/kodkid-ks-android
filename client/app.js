// Jembatan ke aplikasi Android (android/app/.../PerangkatPlugin.java). Di browser biasa, APP bernilai null.
const C = window.Capacitor, panggil = (m, o = {}) => C.nativePromise('Perangkat', m, o), iklan = (m) => C.nativePromise('Iklan', m, {});
export const APP = C?.isNativePlatform?.() ? {
  alamat: () => panggil('alamat').then((r) => r.ip).catch(() => []), // IP lokal HP: WiFi dan hotspot
  negara: () => Promise.race([panggil('negara').then((r) => r.negara), new Promise((r) => setTimeout(r, 1500))]).catch(() => null), // kode negara, misalnya 'id'
  bagi: (text) => panggil('bagi', { text }),
  bicara: (text, o) => { panggil('bicara', { text, ...o }).catch(() => {}); }, // o.lang: 'id' | 'en'. WebView Android tidak punya speechSynthesis
  // iklan (IklanPlugin.java): siapkan = minta persetujuan bila wajib di negara itu lalu muat; isinya true bila tombol privasi iklan harus ada
  siapkanIklan: () => iklan('siapkan').then((r) => !!r.privasi).catch(() => false), iklan: () => iklan('tampil').catch(() => {}), /* selesai setelah iklannya ditutup, atau langsung kalau tidak ada iklan */ privasiIklan: () => { iklan('privasi').catch(() => {}); },
  diam: () => { panggil('diam').catch(() => {}); },
} : null;

// Alamat server pusat, ditanam saat dibangun (tools/app.js). Kosong = alamat halaman ini (versi browser).
export const SERVER = (__SERVER__ || location.origin).replace(/\/+$/, '');
