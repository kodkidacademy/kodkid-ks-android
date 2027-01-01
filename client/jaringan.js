// Jaringan. Pertandingan berjalan di perangkat tuan rumah (shared/room.js) dan pemain lain tersambung langsung lewat
// WebRTC DataChannel di WiFi yang sama. Server pusat hanya mengurus nama, kode room, perkenalan awal, dan skor akhir.
import { Room, PENUH, MAIN } from '../shared/room.js';
const LAMA = 'Gamemu versi lama. Perbarui aplikasi atau muat ulang halaman, lalu gabung lagi.';

const TUNGGU = 15000, HAI = 2000, HILANG = 10000; // batas waktu menyambung, jarak tanda hidup, batas diam sebelum dianggap putus (ms)
const GAGAL = 'Tidak bisa tersambung langsung ke tuan rumah. Pastikan kalian memakai WiFi yang sama. Kalau tetap gagal, pakai hotspot HP.';

// Pewaktu di dalam Worker: tidak ikut dilambatkan browser saat tab tuan rumah tidak sedang dilihat.
function pewaktu(ms, fn) {
  const u = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' })), w = new Worker(u); w.onmessage = fn; return () => { w.terminate(); URL.revokeObjectURL(u); };
}

// Satu sambungan antar perangkat. k = saluran andal (room, tombol), s = saluran cepat yang boleh hilang (posisi).
class Jalur {
  constructor({ sinyal, pesan, buka, tutup, ip = [] }) {
    this.sinyal = sinyal; this.tutup1 = tutup; this.q = []; this.dengar = performance.now(); this.terbuka = false;
    const pc = (this.pc = new RTCPeerConnection()); // tanpa STUN/TURN: hanya alamat jaringan lokal, data tidak pernah lewat internet
    this.k = pc.createDataChannel('k', { negotiated: true, id: 0 }); this.s = pc.createDataChannel('s', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    this.k.onopen = () => { this.terbuka = true; clearTimeout(this.batas); this.dengar = performance.now(); buka?.(); }; this.k.onclose = () => this.tutup();
    this.k.onmessage = this.s.onmessage = (e) => { this.dengar = performance.now(); if (typeof e.data !== 'string' || e.data.length > 32768) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object' && m.t !== 'hai') pesan(m); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.tutup(); };
    pc.onicecandidate = ({ candidate: c }) => {
      if (!c?.candidate) return; this.sinyal({ c: c.toJSON() }); const a = c.candidate.split(' '); if (a[2]?.toLowerCase() !== 'udp' || a[7] !== 'host') return;
      // browser menyamarkan IP lokal menjadi nama .local; aplikasi menambahkan IP aslinya (juga IP hotspot) di port yang sama
      ip.forEach((x, i) => { if (x === a[4]) return; const b = [...a]; b[0] = `candidate:${9000 + i}`; b[4] = x; this.sinyal({ c: { ...c.toJSON(), candidate: b.join(' ') } }); });
    };
    this.batas = setTimeout(() => this.tutup(), TUNGGU);
  }
  async tawar() { try { await this.pc.setLocalDescription(); this.sinyal({ sdp: this.pc.localDescription.toJSON() }); } catch { this.tutup(); } }
  async terima(d) {
    const { pc } = this; try {
      if (d.sdp) { await pc.setRemoteDescription(d.sdp); for (const c of this.q.splice(0)) await pc.addIceCandidate(c).catch(() => {}); if (d.sdp.type === 'offer') await this.tawar(); }
      else if (d.c) { if (pc.remoteDescription) await pc.addIceCandidate(d.c).catch(() => {}); else this.q.push(d.c); }
    } catch { /* sinyal usang dari sambungan sebelumnya */ }
  }
  kirim(o, cepat) { const c = cepat ? this.s : this.k; if (c.readyState !== 'open' || (cepat && c.bufferedAmount > 65536)) return; try { c.send(JSON.stringify(o)); } catch { /* sedang ditutup */ } }
  tutup(nanti = 0) { if (this.mati) return; this.mati = true; clearTimeout(this.batas); setTimeout(() => this.pc.close(), nanti); this.tutup1?.(); }
}

// Tanda hidup dua arah. Kalau perangkat ini sendiri yang sempat tertidur, hitungan diam dimulai ulang supaya tidak salah memutus.
function jaga(daftar, sepi) {
  let lalu = performance.now(); const t = setInterval(() => { const now = performance.now(), tidur = now - lalu > HAI * 2; lalu = now; for (const j of [...daftar()]) { if (!j.terbuka) continue; if (tidur) j.dengar = now; j.kirim({ t: 'hai' }); if (now - j.dengar > HILANG) j.tutup(); else sepi?.(now - j.dengar); } }, HAI); return () => clearInterval(t);
}

// Tuan rumah: menjalankan Room dan melayani tamu. kode null = Lawan Bot, sepenuhnya di perangkat ini.
class Host {
  // tamat() = level Tantangan Pejabat yang sudah dimenangkan pemilik perangkat ini
  constructor({ kode, nama, medali, tamat, app, server, pesan, ip }) {
    Object.assign(this, { server, ip }); this.tamu = new Map(); this.aku = { name: nama, medali, get tamat() { return tamat(); }, send: (o) => { const m = JSON.parse(JSON.stringify(o)); queueMicrotask(() => { if (!this.mati) pesan(m); }); } };
    this.room = new Room({ code: kode, tamat, onMain: () => { const { lv, level } = this.room.cfg; this.tercatat = lv ? app && server({ t: 'main', lv }) : server(kode ? { t: 'main' } : { t: 'main', bot: level }); this.detak ??= pewaktu(16, () => { if (this.room.sim) this.room.tick(); else { this.detak?.(); this.detak = null; } }); }, onSkor: (m, rows) => { if (app || !this.room.cfg.lv) server({ t: 'skor', m, rows }, true); } /* uji coba level di browser tidak dicatat */ });
    this.berhenti = jaga(() => [...this.tamu.values()].map((c) => c.jalur));
  }
  perintah(c, m) {
    const r = this.room, tuan = c === this.aku; switch (m.t) {
      case 'i': r.input(c, m); break; case 'char': r.setChar(c, m.id); break; case 'slot': r.move(c, m.to | 0); break; case 'skip': r.trySkip(c); break; case 'kiper': r.setKiper(c, m.tim, m.id); break;
      case 'cfg': if (tuan) r.config(m); break; case 'bot': if (tuan) r.setBot(m.i | 0, !!m.on); break; case 'start': if (tuan) r.start(); break; case 'stop': if (tuan && r.sim?.endless) r.stop(); break;
      case 'halo': if (!tuan && !c.masuk) { c.lama = !m.v; if ([...this.tamu.values()].some((q) => q.masuk && q.lama)) c.tamat = []; const e = c.lama && r.humans().some((q) => q.tamat?.length) ? LAMA : r.add(c, m.char); /* versi sebelum 1.1.0 tidak punya karakter dan venue rahasia */ if (e) { c.send({ t: 'out', msg: e }); c.jalur.tutup(400); } else c.masuk = true; } break;
      case 'leave': if (!tuan) c.jalur.tutup(); break;
    }
  }
  sambut({ id, name, medali, tamat }) {
    const r = this.room; this.tamu.get(id)?.jalur.tutup(); const alasan = r.sim ? 'main' : r.humans().length + [...this.tamu.values()].filter((c) => !c.masuk).length >= 6 ? 'penuh' : null; if (alasan) return this.server({ t: 'tolak', to: id, k: alasan });
    const c = { id, name, medali, tamat: Array.isArray(tamat) ? tamat : [], masuk: false, send: (o) => c.jalur.kirim(o, o.t === 's') }; this.tamu.set(id, c);
    c.jalur = new Jalur({ ip: this.ip, sinyal: (d) => this.server({ t: 'rtc', to: id, d }), pesan: (m) => this.perintah(c, m), tutup: () => { if (this.tamu.get(id) === c) this.tamu.delete(id); r.remove(c); this.server({ t: 'lepas', to: id }); } }); c.jalur.tawar();
  }
  sinyal(from, d) { this.tamu.get(from)?.jalur.terima(d); }
  pergi({ id, k }) { const j = this.tamu.get(id)?.jalur; if (j && (k || !j.terbuka)) j.tutup(); } // putus dari server pusat saja tidak menghentikan permainan
  tutup() { if (this.mati) return; this.mati = true; this.detak?.(); this.berhenti(); this.room.onSkor = null; for (const c of [...this.tamu.values()]) { c.send({ t: 'out', msg: 'Tuan rumah menutup room.' }); c.jalur.tutup(400); } this.room.destroy(); }
}

// Tamu: menampilkan apa yang dikirim tuan rumah dan mengirim tombol.
class Tamu {
  constructor({ id, char, server, pesan, ip, sepi }) {
    this.id = id; const keluar = (msg) => { if (this.mati) return; this.tutup(); pesan({ t: 'out', msg }); };
    this.jalur = new Jalur({ ip, sinyal: (d) => server({ t: 'rtc', to: id, d }), buka: () => this.jalur.kirim({ t: 'halo', v: 1, char }), pesan: (m) => { if (this.mati) return; if (m.t === 'out') keluar(m.msg); else pesan(m); }, tutup: () => keluar(this.jalur.terbuka ? 'Koneksi ke tuan rumah terputus.' : GAGAL) });
    this.berhenti = jaga(() => [this.jalur], sepi);
  }
  tutup() { if (this.mati) return; this.mati = true; this.berhenti(); this.jalur.kirim({ t: 'leave' }); this.jalur.tutup(400); }
}

// WebRTC butuh beberapa detik untuk siap pada pemakaian pertama; disiapkan di latar supaya bergabung ke room terasa langsung.
async function panaskan() { try { const pc = new RTCPeerConnection(); pc.createDataChannel('p'); await pc.setLocalDescription(); pc.close(); } catch { /* tidak didukung: pesan galatnya muncul saat bergabung */ } }

export class Net {
  // pesan(m): pesan untuk tampilan, bentuknya sama untuk tuan rumah maupun tamu; status(tersambung) = koneksi ke server pusat
  constructor({ url, token, app, tamat, nama, ip, pesan, status, toast }) { Object.assign(this, { url, token, app, tamat, medali: [], nama, ip, status, toast, tampil: pesan }); this.coba = 0; this.q = 0; this.n = 0; this.tunda = []; addEventListener('pagehide', () => this.tutup(false)); setTimeout(panaskan, 1200); this.sambung();
    const kembali = () => { if (document.visibilityState === 'visible' && this.nama()) this.pastikan(); }; addEventListener('online', kembali); document.addEventListener('visibilitychange', kembali); // jaringan berganti atau aplikasi dibuka lagi
  }
  sambung() {
    const ws = (this.ws = new WebSocket(this.url));
    ws.onopen = () => { this.coba = 0; this.status(true); if (this.nama()) this.halo(); };
    ws.onclose = (e) => { this.masuk = false; this.status(false); if (this.menunggu) { this.menunggu = null; this.toast('Koneksi ke server terputus.'); } if (e.code === 4001) return this.toast('Nama ini dibuka di tab lain.'); this.ulang = setTimeout(() => this.sambung(), Math.min(15000, 600 * 2 ** this.coba++) * (0.75 + Math.random() / 2)); };
    ws.onmessage = async (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; } const h = this.host; switch (m.t) {
        case 'me': this.masuk = true; this.punya(m.medali); for (const o of this.tunda.splice(0)) this.server(o); if (h?.room.code) this.server({ t: 'buka', code: h.room.code }); this.tampil(m); this.jawab?.(m); break;
        case 'medali': if (m.medali) this.punya(m.medali); this.tampil(m); break;
        case 'tamat': this.tampil(m); break;
        case 'kode': if (h?.room.code) { if (h.room.code !== m.code) { h.room.code = m.code; h.room.sync(); } } else if (this.menunggu?.t === 'create') { const { char, ...cfg } = this.menunggu; this.menunggu = null; this.tutup(false); this.host = this.buatHost(m.code); this.host.room.config(cfg); this.host.room.add(this.host.aku, char); } break;
        case 'masuk': if (this.menunggu?.t === 'join') { const { char } = this.menunggu; this.menunggu = null; this.tutup(false); this.n = 0; this.tamu = new Tamu({ id: m.host, char, ip: this.alamat, server: (o) => this.server(o), pesan: (q) => this.pesan(q), sepi: (ms) => { if (ms > 3000 && this.main) this.toast('Menunggu tuan rumah…'); } }); } break;
        case 'tamu': h?.sambut(m); break; case 'pergi': h?.pergi(m); break;
        case 'rtc': if (h) h.sinyal(m.from, m.d); else if (this.tamu?.id === m.from) this.tamu.jalur.terima(m.d); break;
        case 'tolak': if (this.tamu) this.pesan({ t: 'out', msg: { main: MAIN, penuh: PENUH }[m.k] ?? 'Tuan rumah menutup room.' }); break;
        case 'err': this.menunggu = null; this.tampil(m); break;
      }
    };
  }
  halo() { return this.server({ t: 'hello', name: this.nama(), token: this.token, app: this.app }); }
  punya(d) { this.medali = d ?? []; const h = this.host; if (h) { h.aku.medali = this.medali; if (!h.room.sim) h.room.sync(); } }
  // Buang sambungan lama dan buat yang baru sekarang juga. Saat internet HP mati atau berpindah jaringan, sambungan lama sering tetap tampak terbuka padahal sudah mati.
  baru() { const w = this.ws; w.onopen = w.onclose = w.onmessage = null; try { w.close(); } catch { /* sudah tertutup */ } clearTimeout(this.ulang); this.coba = 0; this.masuk = false; this.status(false); if (this.menunggu) { this.menunggu = null; this.toast('Koneksi ke server terputus.'); } this.sambung(); }
  // Pastikan server benar-benar menjawab: menyapa, dan kalau diam atau tertutup, ganti sambungannya. Hasil: pesan 'me', atau null setelah batas waktu.
  pastikan(batas = 14000) {
    return (this.periksa ??= new Promise((r) => {
      const mulai = performance.now(); let ws = null, sejak = mulai, sapa = false, i = 0; const usai = (m) => { clearInterval(i); this.periksa = this.jawab = null; r(m); }; this.jawab = usai;
      const cek = () => {
        const now = performance.now(); if (now - mulai > batas) return usai(null); if (this.ws !== ws) { ws = this.ws; sejak = now; sapa = false; }
        if (ws.readyState === 1 && !sapa) { sapa = true; sejak = now; this.halo(); } else if (ws.readyState >= 2 ? now - sejak > 700 || now - mulai < 50 : now - sejak > (sapa ? 3500 : 5000)) this.baru();
      }; i = setInterval(cek, 100); cek();
    }));
  }
  buatHost(kode) { return new Host({ kode, nama: this.nama(), medali: this.medali, tamat: this.tamat, app: this.app, ip: this.alamat, server: (o, penting) => this.server(o, penting), pesan: (q) => this.pesan(q) }); }
  server(o, penting) {
    if (penting) { this.tunda.push(o); this.pastikan(); return true; } // skor: dikirim setelah server terbukti menjawab, supaya tidak hilang di sambungan mati
    if (this.ws.readyState === 1 && (this.masuk || o.t === 'hello')) { this.ws.send(JSON.stringify(o)); return true; } return false;
  }
  // Pesan dari room (sendiri atau tuan rumah). Snapshot lama dibuang; event dari paket yang hilang disusulkan.
  pesan(m) {
    if (m.t === 'go') { this.n = 0; this.main = true; } if (m.t === 'end') this.main = false; if (m.t === 'out') this.tutup();
    if (m.t === 's') { if (m.n <= this.n) return; if (this.n) m.e = [...m.l.filter((q) => q[0] > this.n).flatMap((q) => q[1]), ...m.e]; this.n = m.n; } this.tampil(m);
  }
  input(i) { const o = { t: 'i', q: ++this.q, ...i }; if (this.host) this.host.perintah(this.host.aku, o); else this.tamu?.jalur.kirim(o, !o.p.length); }
  async send(o) {
    switch (o.t) {
      case 'hello': if (!this.halo()) this.toast('Belum tersambung ke server. Coba lagi sebentar.'); return;
      case 'quick': { this.tutup(); const h = (this.host = this.buatHost(null)); h.room.config(o); if (o.lv) h.room.petualangan(o.lv); h.room.add(h.aku, o.char); h.room.start(); return; }
      case 'create': case 'join': this.alamat = (await this.ip?.()) ?? []; this.menunggu = o; if (o.t === 'join') this.toast('Menyambung ke tuan rumah…'); if (!this.server(o.t === 'create' ? { t: 'buka' } : { t: 'join', code: o.code })) { this.menunggu = null; this.toast('Belum tersambung ke server. Coba lagi sebentar.'); } return;
      case 'leave': this.pesan({ t: 'out' }); return;
      default: if (this.host) this.host.perintah(this.host.aku, o); else this.tamu?.jalur.kirim(o);
    }
  }
  tutup(kabari = true) { this.main = false; if (!this.host && !this.tamu) return; const kode = this.tamu || this.host.room.code; this.host?.tutup(); this.tamu?.tutup(); this.host = this.tamu = null; if (kabari && kode) this.server({ t: 'keluar' }); }
}
