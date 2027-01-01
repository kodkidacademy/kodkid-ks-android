// Menu, lobby, HUD, dan dialog (DOM biasa di atas kanvas).
import { CHAR, CHARS, setara } from '../shared/characters.js';
import { ARENAS } from '../shared/moves.js';
import { BIASA, LEVEL, bolehKarakter, bolehVenue, levelKarakter, levelTerbuka, levelVenue } from '../shared/petualangan.js';
import { SPESIAL } from '../shared/gaya.js';
import { APP, SERVER } from './app.js';
import { LANG, tr, bahasa, bahasaku, saatBerubah } from './bahasa.js';
import { bantuan } from './bantuan.js';
import { medali, NAMA_MEDALI } from './medali.js';

export const $ = (q, r = document) => r.querySelector(q);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const IC = {
  on: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 19V5L7.500 9.500zM15.500 8.500a5 5 0 010 7M18 6a9 9 0 010 12"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>', small: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>',
};
// Di komputer pengembang (localhost) semua level, karakter, dan venue terbuka supaya mudah dicoba; buka /#terkunci untuk melihat keadaan pemain browser.
const tingkat = (n) => tr(n === 2 ? 'Ganas' : n ? 'Normal' : 'Santai'); // nama tingkat bot
const UJI = !APP && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.hash !== '#terkunci', SEMUA = LEVEL.map((_, i) => i + 1);
const GEMBOK = '<svg class="gbk" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0110 0v3h1.500v11h-13V10zm2.500 0h5V7a2.500 2.500 0 00-5 0z" fill="currentColor"/></svg>';
const VENUE = Object.fromEntries(ARENAS.map((a) => [a[0], a[2]]));
const TIM = ['#e2312d', '#1d5fd0'], NT = ['Merah', 'Biru'];

const acak = () => BIASA[Math.floor(Math.random() * BIASA.length)].id, kecil = (n) => String(n ?? '').trim().toLowerCase(), ingatan = () => { try { return JSON.parse(localStorage.ksTamat || '{}') ?? {}; } catch { return {}; } };
export class UI {
  constructor(o) {
    let q = {}; try { q = JSON.parse(localStorage.ksQuick || '{}'); } catch { /* setelan rusak: pakai bawaan */ }
    Object.assign(this, o); this.sel = CHARS.some((c) => c.id === localStorage.ksChar) ? localStorage.ksChar : BIASA[Math.floor(Math.random() * BIASA.length)].id; this.q = { endless: false, time: 180, level: 1, arena: 'gedung', rompi: false, ...q }; if (!Array.isArray(this.q.kiper)) this.q.kiper = ['acak', 'acak']; this.pops = []; this.pan = $('#panel'); this.dlg = $('#dlg'); if (!this.boleh(this.sel)) this.sel = acak();
    this.jejer(); $('#jejer').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) this.choose(b.dataset.c); };
    document.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => { const i = CHARS.findIndex((c) => c.id === (this.intip ?? this.sel)); this.choose(CHARS[(i + +b.dataset.nav + CHARS.length) % CHARS.length].id); }; });
    const fs = $('#bPenuh'), draw = () => { fs.innerHTML = document.fullscreenElement || document.webkitFullscreenElement ? IC.small : IC.full; }; draw(); document.addEventListener('fullscreenchange', draw); document.addEventListener('webkitfullscreenchange', draw); fs.onclick = () => this.fullscreen();
    const sd = $('#bSuara'); sd.innerHTML = this.audio.vol > 0 ? IC.on : IC.off; sd.onclick = () => { this.audio.setVol(this.audio.vol > 0 ? 0 : 0.8); sd.innerHTML = this.audio.vol > 0 ? IC.on : IC.off; if (!this.audio.vol) { window.speechSynthesis?.cancel(); this.app?.diam(); } }; if (this.app) $('#bPenuh').hidden = true;
    $('#bKeluar').onclick = () => this.confirmLeave(); this.dlg.addEventListener('click', (e) => { if (e.target === this.dlg || e.target.closest('[data-tutup]')) this.dlg.close(); }); this.dlg.addEventListener('close', () => { if (this.usai && !this.dlg.open) { this.usai = false; this.hasilDitutup().then(() => this.pamerkan()); } }); $('#pilih').hidden = false; saatBerubah(() => this.plate()); bahasa(bahasaku()); this.plate();
    addEventListener('click', (e) => { if (e.target.closest('button')) this.audio.click(); });
  }
  async fullscreen() {
    const d = document, e = d.documentElement; try {
      if (d.fullscreenElement || d.webkitFullscreenElement) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const f = e.requestFullscreen || e.webkitRequestFullscreen; if (!f) return this.toast('Di iPhone: ketuk Bagikan, lalu Tambah ke Layar Utama untuk layar penuh.'); await f.call(e, { navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape').catch(() => {}); }
    } catch { this.toast('Browser ini menolak layar penuh.'); }
  }
  bahasaSendiri() { bahasa(bahasaku()); }
  gantiBahasa(l) { localStorage.ksLang = l; bahasa(l); if (this.G.prevId) this.papanNama?.(this.G.prevId); }
  toast(t) { const e = $('#toast'); e.textContent = tr(t); e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), 3200); }
  err() { this.wait = null; }
  online(v) { this.net = v; const e = $('#net'); if (e) e.hidden = v; }
  me(m) { if (Array.isArray(m.tamat)) this.ingatTamat(m.tamat); const s = $('#rekor'); if (s) s.innerHTML = this.rekor(m); if (this.wait) { const f = this.wait; this.wait = null; f(); } }
  rekor(m) { return m?.stats ? medali(m.medali) + tr('{0} menang, {1} kalah, {2} gol', +m.stats.wins, +m.stats.losses, +m.stats.goals) : ''; }

  // ---------- pilih karakter
  // tamat(): level yang sudah dimenangkan nama ini. Sumbernya server; salinannya disimpan supaya hadiahnya tetap bisa dipakai tanpa internet
  tamat() { if (UJI) return SEMUA; if (!this.app) return []; const d = ingatan()[kecil(localStorage.ksName)]; return Array.isArray(d) ? d : []; }
  ingatTamat(d) { if (!this.app) return; const lama = this.tamat(); localStorage.ksTamat = JSON.stringify({ ...ingatan(), [kecil(localStorage.ksName)]: d }); if (lama.join() !== d.join()) this.segarkan(); }
  boleh(id) { return bolehKarakter(id, this.tamat()); }
  segarkan() { this.jejer(); if (this.G.match) return; if (!this.boleh(this.sel)) this.sel = acak(); this.intip = null; this.plate(); this.G.prevId = null; this.preview(this.sel); }
  jejer() { $('#jejer').innerHTML = CHARS.map((c) => { const k = !this.boleh(c.id); return `<button role="option" data-c="${c.id}"${c.rahasia ? ` class="${k ? 'knc' : 'rhs'}"` : ''} style="--w:${c.color}">${k ? GEMBOK + '???' : c.name}</button>`; }).join(''); }
  syarat(lv) { return tr(this.app ? 'Kalahkan Level {0} di Tantangan Pejabat untuk membukanya.' : 'Kalahkan Level {0} di Tantangan Pejabat (aplikasi Android) untuk membukanya.', lv); }
  pakai() { if (!this.intip) return; this.intip = null; this.plate(); this.preview(this.sel); this.toast(tr('Karakter itu masih terkunci. Kamu memakai {0}.', CHAR[this.sel].name)); }
  choose(id) { if (!this.boleh(id)) { this.intip = id; this.plate(); this.preview(id); return; } this.intip = null; this.sel = id; localStorage.ksChar = id; this.plate(); this.preview(id); if (this.G.room) this.send({ t: 'char', id }); }
  plate() {
    const pilih = (id) => document.querySelectorAll('#jejer button').forEach((b) => { const on = b.dataset.c === id; b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    if (this.intip) { const p = $('#plat'); p.style.setProperty('--w', '#8a3ffc'); p.innerHTML = `<h2>???</h2><div class="peran">${tr('Karakter rahasia')}</div><p>${this.syarat(levelKarakter(this.intip))}</p>`; return pilih(this.intip); }
    const c = setara(CHAR[this.sel]), g = SPESIAL[this.sel], v = (x, a, b) => Math.round(((x - a) / (b - a)) * 80 + 20) + '%', p = $('#plat'); p.style.setProperty('--w', c.color); p.innerHTML = `<h2>${c.name}</h2><div class="peran">${tr(c.role)}</div><p><b>${tr(g.name)}:</b> ${tr(g.desc)}</p><p class="rs"><b>${tr('Saat RUSUH:')}</b> ${tr(c.special)}</p><div class="stat">${[['Tendangan', c.power, 0.94, 1.15], ['Lari', c.speed, 0.84, 1.16], ['Tahan', c.hp, 88, 125]].map(([n, x, a, b]) => `<span>${tr(n)} <b>${v(x, a, b)}</b><i style="--v:${v(x, a, b)}"></i></span>`).join('')}</div>`;
    pilih(this.sel);
  }
  seg(k, opts, v, dis) { return `<div class="seg${opts.length > 5 ? ' byk' : ''}" data-k="${k}">${opts.map(([x, t, s, r]) => `<button data-v="${x}"${r > 1 ? ' class="knc" data-kunci' : r ? ' class="rhs"' : ''} aria-pressed="${String(x) === String(v)}" ${dis ? 'disabled' : ''}>${t}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`; }
  settings(c, dis, hadiah) {
    // bahasa dan rompi hanya muncul untuk tuan rumah; kiper dalam room dipilih di daftar tim
    return `<div class="atur">${dis ? '' : `<div><b>${tr('Bahasa')}</b>${this.seg('lang', [['id', 'Indonesia'], ['en', 'English']], LANG)}</div>`}<button class="saklar" role="switch" data-endless aria-checked="${c.endless}" ${dis ? 'disabled' : ''}><i></i><span><b>Endless</b><small>${tr('Main bola tanpa batas waktu. Tidak ada menang atau kalah.')}</small></span></button>
    ${c.endless ? '' : `<div><b>${tr('Lama pertandingan')}</b>${this.seg('time', [[180, 3], [300, 5], [600, 10]].map(([d, n]) => [d, tr('{0} mnt', n)]), c.time, dis)}<small class="ket">${tr('Kalau seri, lanjut gol emas.')}</small></div>`}<div><b>${tr('Bot')}</b>${this.seg('level', [[0, tr('Santai')], [1, tr('Normal')], [2, tr('Ganas')]], c.level, dis)}${hadiah && !c.endless ? `<small class="ket hadiah">${medali([c.level])}${tr('Menang: {0}', tr(NAMA_MEDALI[c.level]))}</small>` : ''}</div>
    <div><b>${tr('Arena')}</b>${this.seg('arena', [...ARENAS.map(([id, n, , r]) => (r && id !== c.arena && !bolehVenue(id, this.tamat()) ? [id, GEMBOK + '???', '', 2] : [id, tr(n), '', r])), ['acak', tr('Acak')]], c.arena ?? 'gedung', dis)}</div>${dis ? '' : `<button class="saklar" role="switch" data-rompi aria-checked="${c.rompi}"><i></i><span><b>${tr('Rompi tim')}</b><small>${tr('Pakai rompi merah dan biru di atas baju karakter.')}</small></span></button>`}</div>`;
  }
  pilihKiper(t, v, label, boleh) { return `<label class="kiper"><span>${label}</span>${boleh ? `<select data-kiper="${t}">${[['acak', tr('Acak')], ...CHARS.filter((c) => c.id === v || this.boleh(c.id)).map((c) => [c.id, c.name])].map(([id, n]) => `<option value="${id}" ${id === v ? 'selected' : ''}>${n}</option>`).join('')}</select>` : `<b>${v === 'acak' ? tr('Acak') : CHAR[v].name}</b>`}</label>`; }
  bindSettings(root, fn) { root.querySelectorAll('.seg button').forEach((b) => { b.onclick = () => { if ('kunci' in b.dataset) return this.toast(this.syarat(levelVenue(b.dataset.v))); const k = b.closest('.seg').dataset.k; if (k === 'lang') this.gantiBahasa(b.dataset.v); fn({ [k]: k === 'arena' || k === 'lang' ? b.dataset.v : +b.dataset.v }); }; }); const e = $('[data-endless]', root); if (e) e.onclick = () => fn({ endless: e.getAttribute('aria-checked') !== 'true' }); const v = $('[data-rompi]', root); if (v) v.onclick = () => fn({ rompi: v.getAttribute('aria-checked') !== 'true' }); }

  // ---------- beranda
  // lokal: Lawan Bot berjalan di perangkat ini, jadi tidak perlu menunggu server
  login(then, lokal) { this.pakai(); const n = $('#nama')?.value.trim() ?? localStorage.ksName; if (!n || n.length < 2) { this.toast('Isi nama dulu, minimal 2 huruf.'); $('#nama')?.focus(); return; } localStorage.ksName = n; if (this.G.me?.name === n) return then(); if (lokal) { if (this.net) this.send({ t: 'hello' }); return then(); } this.wait = then; this.send({ t: 'hello' }); }
  home() {
    const code = new URLSearchParams(location.search).get('room') || ''; this.pan.innerHTML = `<h1 class="judul"><span>Kunuha</span><span>Street Soccer</span></h1><p>${tr('Bola jalanan 4 lawan 4. Awas, sewaktu-waktu bisa RUSUH!')}</p>
      <p id="net" style="color:var(--merah);font-weight:700" ${this.net !== false ? 'hidden' : ''}>${this.app ? tr('Belum tersambung ke server. Nyalakan internet agar medali dan skor tercatat.') : tr('Belum tersambung ke server. Lawan Bot tetap bisa dimainkan.')}</p>
      <label class="isi">${tr('Nama di lapangan')}<input type="text" id="nama" maxlength="12" placeholder="${tr('contoh: Ucok')}" autocomplete="off" value="${esc(localStorage.ksName || '')}"></label><small id="rekor">${this.rekor(this.G.me)}</small>
      <button class="btn m" id="cepat">${tr('Lawan Bot')}</button>${this.app || UJI ? '<button class="btn k" id="tualang">' + tr('Tantangan Pejabat') + '</button>' : ''}${this.app ? `<button class="btn" id="buat">${tr('Buat Room Satu WiFi')}</button>` : `<small class="ket">${tr('Mau main bareng? Minta teman satu WiFi membuat room di aplikasi Android Kunuha Street Soccer, lalu masukkan kodenya.')}</small>`}
      <div class="baris"><input type="text" id="kode" maxlength="4" placeholder="${tr('Kode room')}" autocapitalize="characters" autocomplete="off" aria-label="${tr('Kode room')}" value="${esc(code)}"><button class="btn h" id="gabung">${tr('Gabung')}</button></div>
      <div class="tautan"><button id="cara">${tr('Cara main')}</button><button id="skor">${tr('Papan skor')}</button><button id="grafis">${tr(this.low ? 'Grafis: Ringan' : 'Grafis: Bagus')}</button><button id="bahasa" lang="${LANG === 'id' ? 'en' : 'id'}">${LANG === 'id' ? 'English' : 'Indonesia'}</button><button id="privasi" ${this.privasi ? '' : 'hidden'}>${tr('Privasi iklan')}</button></div>`;
    $('#bahasa').onclick = () => { const n = $('#nama').value, k = $('#kode').value; this.gantiBahasa(LANG === 'id' ? 'en' : 'id'); this.home(); $('#nama').value = n; $('#kode').value = k; }; $('#nama').onchange = () => { const n = $('#nama').value.trim(); if (n.length < 2 || n === this.G.me?.name) return; localStorage.ksName = n; $('#rekor').innerHTML = ''; this.segarkan(); if (this.net) this.send({ t: 'hello' }); }; $('#cepat').onclick = () => this.login(() => this.quick(), true); if ($('#tualang')) $('#tualang').onclick = () => this.login(() => this.petualangan(), true); if (this.app) $('#buat').onclick = () => this.login(() => this.send({ t: 'create', char: this.sel, lang: LANG, rompi: this.q.rompi })); const join = () => { const k = $('#kode').value.trim().toUpperCase(); if (k.length !== 4) return this.toast('Kode room terdiri dari 4 karakter.'); this.login(() => this.send({ t: 'join', code: k, char: this.sel })); }; $('#gabung').onclick = join; $('#kode').onkeydown = (e) => { if (e.key === 'Enter') join(); }; $('#cara').onclick = () => this.help(); $('#privasi').onclick = () => this.app.privasiIklan(); $('#skor').onclick = () => this.board(); $('#grafis').onclick = () => { localStorage.ksGrafis = this.low ? 'bagus' : 'ringan'; location.reload(); }; this.pan.scrollTop = 0;
  }
  quick() {
    if (!bolehVenue(this.q.arena, this.tamat())) this.q.arena = 'gedung'; this.q.kiper = this.q.kiper.map((k) => (k === 'acak' || (CHAR[k] && this.boleh(k)) ? k : 'acak'));
    const draw = () => { this.stage?.(this.q.arena); const st = this.pan.scrollTop; this.pan.innerHTML = `<h2>${tr('Lawan Bot')}</h2><p>${tr('Pilih karakter di kanan, atur pertandingan, lalu turun ke lapangan. Dua temanmu, tiga lawan, dan kedua kiper dimainkan bot.')}</p><div class="baris">${this.pilihKiper(0, this.q.kiper[0], tr('Kiper timmu'), true)}${this.pilihKiper(1, this.q.kiper[1], tr('Kiper lawan'), true)}</div>${this.settings(this.q, false, !!this.app)}<div class="kaki baris"><button class="btn p" id="balik" style="flex:.5">${tr('Kembali')}</button><button class="btn m" id="gas">${tr('Main Bola')}</button></div>`; this.bindSettings(this.pan, (p) => { Object.assign(this.q, p); delete this.q.lang; localStorage.ksQuick = JSON.stringify(this.q); draw(); this.pan.scrollTop = st; }); this.pan.querySelectorAll('[data-kiper]').forEach((e) => { e.onchange = () => { this.q.kiper[+e.dataset.kiper] = e.value; localStorage.ksQuick = JSON.stringify(this.q); }; }); $('#balik').onclick = () => (this.G.room ? this.send({ t: 'leave' }) : this.home()); $('#gas').onclick = () => this.mulaiBot(); }; draw();
  }
  // ---------- Adventure: lima level, lawan dan venue rahasia (lihat shared/petualangan.js)
  petualangan(lv = this.lv) {
    const T = this.tamat(), buka = (n) => levelTerbuka(n, T); if (!lv || !buka(lv)) lv = SEMUA.find((n) => buka(n) && !T.includes(n)) ?? 1; this.lv = lv; const Q = LEVEL[lv - 1], B = CHAR[Q.bos]; this.stage?.(Q.arena);
    this.pan.innerHTML = `<h2>${tr('Tantangan Pejabat')}</h2><p class="lvlket">${tr('Kalahkan tim rahasia di setiap level untuk membuka karakter dan venue mereka.')}</p><div class="lvl">${LEVEL.map((q, i) => { const n = i + 1, b = buka(n); return `<button data-lv="${n}" aria-pressed="${n === lv}" class="${T.includes(n) && !UJI ? 'tmt' : ''}" ${b ? '' : 'disabled'}><i>${b ? n : GEMBOK}</i><span><b>${b ? CHAR[q.bos].name : '???'}</b><small>${b ? tr(VENUE[q.arena]) : tr('Terkunci')}</small></span></button>`; }).join('')}</div>
      <div class="bos" style="--w:${B.color}"><b>${tr('Level {0}: {1}', lv, B.name)}</b><small>${tr(B.role)}, ${tr(VENUE[Q.arena])}</small><p class="crt">${tr(Q.cerita)}</p><p><b>${tr('Pertandingan:')}</b> ${tr('{0} menit, lawan {1}, rekan setim {2}', Q.time / 60, tingkat(Q.bot), tingkat(Q.teman))}</p><p><b>${tr('Aturan khusus:')}</b> ${tr(Q.aturan)}</p><p><b>${tr('Hadiah:')}</b> ${tr('karakter {0} dan venue {1}', B.name, tr(VENUE[Q.arena]))}</p></div>
      <div class="kaki baris"><button class="btn p" id="balik" style="flex:.5">${tr('Kembali')}</button><button class="btn m" id="gas">${tr('Mulai Level {0}', lv)}</button></div>`; this.pan.scrollTop = 0;
    this.pan.querySelectorAll('[data-lv]').forEach((b) => { b.onclick = () => this.petualangan(+b.dataset.lv); }); $('#balik').onclick = () => { this.stage?.(this.q.arena); if (this.G.room) this.send({ t: 'leave' }); else this.home(); }; $('#gas').onclick = () => this.mulaiLevel(lv);
  }
  // Wajib internet: kemenangannya disimpan server dan iklan tampil setelah selesai.
  async mulaiLevel(lv) {
    this.pakai(); const main = () => this.send({ t: 'quick', char: this.sel, rompi: this.q.rompi, lang: LANG, lv }); if (!this.app) return main(); const h = await this.periksaServer(); if (!h) return; const { m, web } = h;
    if (m?.stats && Array.isArray(m.tamat)) return levelTerbuka(lv, this.tamat()) ? main() : this.petualangan();
    this.open(`<h2>${tr(m ? 'Server belum bisa mencatat' : web ? 'Server game tidak menjawab' : 'Internet mati')}</h2><p>${tr(m || web ? 'Kemenangan level belum bisa disimpan. Coba lagi sebentar.' : 'Tantangan Pejabat butuh internet supaya kemenanganmu tersimpan. Nyalakan internet, lalu coba lagi.')}</p><small class="ket">${this.kodeGalat(m, web)}</small><div class="baris"><button class="btn p" data-tutup>${tr('Tutup')}</button><button class="btn m" id="lagi">${tr('Coba Lagi')}</button></div>`);
    $('#lagi').onclick = () => { this.dlg.close(); this.mulaiLevel(lv); };
  }
  kodeGalat(m, web) { return tr('Kode: {0}', `${m ? 'db' : web ? 'ws' : 'net'}-${this.sambungan()}-${navigator.onLine ? 1 : 0}`); }
  // m = jawaban server atau null, web = server bisa dihubungi; null kalau sedang diperiksa atau pemain sudah pindah layar
  async periksaServer() {
    if (this.cek) return null; this.cek = true; const b = $('#gas'), t = b?.textContent; if (b) { b.disabled = true; b.textContent = tr('Memeriksa internet…'); }
    const m = await this.pastikan(), web = m ? true : await fetch(SERVER + '/api/leaderboard', { cache: 'no-store', signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false); this.cek = false; if (b?.isConnected) { b.disabled = false; b.textContent = t; } else if (!$('#gas')) return null; return { m, web };
  }
  // Aplikasi Android: pastikan server menjawab dulu, karena medali dan skor hanya tercatat saat online.
  async mulaiBot() {
    this.pakai(); const main = () => this.send({ t: 'quick', char: this.sel, ...this.q, lang: LANG }); if (!this.app) return main(); const h = await this.periksaServer(); if (!h) return; const { m, web } = h;
    if (m?.stats) return main();
    this.open(`<h2>${tr(m ? 'Server belum bisa mencatat' : web ? 'Server game tidak menjawab' : 'Internet mati')}</h2><p>${tr(m || web ? 'Medali dan skor pertandingan ini tidak akan tercatat. Coba lagi sebentar.' : 'Nyalakan internet dulu agar medali dan skor tercatat. Tanpa internet kamu tetap bisa main, tapi hasilnya tidak disimpan.')}</p><small class="ket">${this.kodeGalat(m, web)}</small><div class="baris"><button class="btn p" id="tanpa">${tr('Main Tanpa Dicatat')}</button><button class="btn m" id="lagi">${tr('Coba Lagi')}</button></div>`);
    $('#tanpa').onclick = () => { this.dlg.close(); main(); }; $('#lagi').onclick = () => { this.dlg.close(); this.mulaiBot(); };
  }
  medaliBaru(m) { // hasil dari server setelah menang Lawan Bot
    const e = $('#hadiah'), n = tr(NAMA_MEDALI[m.level]), t = !m.medali ? tr('Medali gagal disimpan di server.') : m.baru ? tr('{0} diraih!', n) : tr('{0} sudah kamu miliki.', n);
    clearTimeout(this.tm); if (e && this.dlg.open) { e.innerHTML = (m.medali ? medali([m.level]) : '') + `<b>${t}</b>`; e.classList.toggle('baru', !!m.baru); } else this.toast(t); const s = $('#rekor'); if (s) s.innerHTML = this.rekor(this.G.me);
  }
  // hasil dari server setelah memenangkan level
  tamatBaru(m) {
    clearTimeout(this.tm); const Q = LEVEL[m.lv - 1], e = $('#hadiah'), n = CHAR[Q.bos].name, ven = tr(VENUE[Q.arena]); if (m.tamat) { if (this.G.me) this.G.me.tamat = m.tamat; if (m.baru) { this.baru = Q.bos; this.lv = Math.min(m.lv + 1, LEVEL.length); } this.ingatTamat(m.tamat); if (!this.G.match && $('.lvl')) this.petualangan(); }
    if (!e || !this.dlg.open) { this.toast(m.tamat ? tr('{0} dan venue {1} terbuka.', n, ven) : tr('Kemenangan gagal disimpan di server.')); return this.pamerkan(); }
    e.className = m.baru ? 'buka' : ''; e.style.setProperty('--w', CHAR[Q.bos].color); e.innerHTML = !m.tamat ? tr('Kemenangan gagal disimpan di server.') : !m.baru ? tr('{0} dan venue {1} sudah terbuka.', n, ven) : `<small>${tr('Karakter dan venue baru terbuka!')}</small><b>${n}</b><span>${ven}</span>${m.tamat.length >= LEVEL.length ? `<small>${tr('Semua level selesai. Kamu juara Tantangan Pejabat!')}</small>` : ''}`;
  }
  // karakter yang baru dibuka langsung tampil di menu setelah hasil dan iklannya ditutup
  pamerkan() { const id = this.baru; if (!id || this.G.match || this.dlg.open) return; this.baru = null; this.choose(id); this.toast(tr('{0} siap dimainkan!', CHAR[id].name)); }
  // ---------- lobby
  room(r) {
    if (!r.code) return r.cfg.lv ? this.petualangan(this.lv ?? r.cfg.lv) : this.quick(); // Lawan Bot dan Adventure: tidak ada lobi
    const me = r.slots[r.you]; if (me && me.char !== this.sel) { this.sel = me.char; this.plate(); this.preview(me.char); } const st = this.pan.scrollTop; this.stage?.(r.cfg.arena);
    const slot = (s, i) => {
      const act = s ? (s.bot && r.host ? `<button class="btn p" data-off="${i}">${tr('Hapus')}</button>` : s.host ? `<small>${tr('Tuan rumah')}</small>` : '') : r.host ? `<button class="btn" data-on="${i}">+ Bot</button>` : '', pindah = i !== r.you && (!s || s.bot) ? `<button class="btn p" data-ke="${i}">${tr('Pindah')}</button>` : '';
      return `<div class="slot ${i === r.you ? 'aku' : ''}" style="--w:${TIM[i < 3 ? 0 : 1]}"><div style="min-width:0"><span class="nm"><b>${s ? esc(s.name) : tr('Kosong')}</b>${medali(s?.medali)}</span><small>${s ? tr(CHAR[s.char].role) + (s.bot ? ', bot' : '') : tr('otomatis diisi bot')}</small></div><span class="baris">${pindah}${act}</span></div>`;
    };
    const S = r.slots.map(slot); this.pan.innerHTML = `<div><b>${tr('Kode room (satu WiFi)')}</b><div class="kode"><output>${r.code}</output><button class="btn p" id="salin">${tr('Bagikan')}</button></div></div>
      <div class="slots">${[0, 1].map((t) => `<div class="tim" style="color:${TIM[t]}">${tr(`Tim ${NT[t]}`)}</div>${S.slice(t * 3, t * 3 + 3).join('')}${this.pilihKiper(t, r.cfg.kiper[t], tr('Kiper (bot)'), r.host || (r.you < 3 ? 0 : 1) === t)}`).join('')}</div>${this.settings(r.cfg, !r.host)}
      <div class="kaki baris"><button class="btn p" id="keluar" style="flex:.5">${tr('Keluar')}</button>${r.host ? `<button class="btn m" id="mulai">${tr('Mulai')}</button>` : `<b style="flex:1;text-align:center">${tr('Menunggu tuan rumah memulai')}</b>`}</div>`; this.pan.scrollTop = st;
    // pilihan rompi di room juga diingat untuk pertandingan berikutnya
    if (r.host) this.bindSettings(this.pan, (p) => { if ('rompi' in p) { this.q.rompi = p.rompi; localStorage.ksQuick = JSON.stringify(this.q); } this.send({ t: 'cfg', ...p }); }); this.pan.querySelectorAll('[data-on]').forEach((b) => { b.onclick = () => this.send({ t: 'bot', i: +b.dataset.on, on: true }); }); this.pan.querySelectorAll('[data-off]').forEach((b) => { b.onclick = () => this.send({ t: 'bot', i: +b.dataset.off, on: false }); }); this.pan.querySelectorAll('[data-ke]').forEach((b) => { b.onclick = () => this.send({ t: 'slot', to: +b.dataset.ke }); });
    this.pan.querySelectorAll('[data-kiper]').forEach((e) => { e.onchange = () => this.send({ t: 'kiper', tim: +e.dataset.kiper, id: e.value }); });
    $('#keluar').onclick = () => this.send({ t: 'leave' }); if ($('#mulai')) $('#mulai').onclick = () => this.send({ t: 'start' }); $('#salin').onclick = async () => { const u = `${this.app ? SERVER + '/' : location.origin + location.pathname}?room=${r.code}`; try { if (this.app) await this.app.bagi(`${tr('Ayo main bola! Sambung ke WiFi yang sama, lalu masukkan kode room: {0}', r.code)}\n${u}`); else if (navigator.share) await navigator.share({ title: 'Kunuha Street Soccer', text: tr('Ayo main bola! Kode room: {0}', r.code), url: u }); else { await navigator.clipboard.writeText(u); this.toast('Tautan room disalin.'); } } catch (e) { if (e.name !== 'AbortError') this.toast(tr('Kirim kode ini ke teman: {0}', r.code)); } };
  }

  // ---------- dialog
  open(h) { this.dlg.innerHTML = h; if (!this.dlg.open) this.dlg.showModal(); this.dlg.scrollTop = 0; }
  help() { this.open(bantuan()); }
  async board() { this.open(`<h2>${tr('Papan skor')}</h2><p>${tr('Memuat…')}</p>`); let r; try { r = await (await fetch(SERVER + '/api/leaderboard')).json(); } catch { r = null; } const me = this.G.me?.name?.toLowerCase(); this.open(`<h2>${tr('Papan skor')}</h2>${r === null ? `<p>${tr('Skor belum bisa ditampilkan. Pastikan ada internet, lalu coba lagi.')}</p>` : r.length ? `<table><tr><th>${tr('Nama')}</th><th>${tr('Menang')}</th><th>${tr('Kalah')}</th><th>${tr('Gol')}</th><th>${tr('Umpan')}</th><th>${tr('Gaya')}</th></tr>${r.map((p, i) => `<tr class="${p.nickname.toLowerCase() === me ? 'aku' : ''}"><td>${i + 1}. ${esc(p.nickname)}</td><td>${p.wins}</td><td>${p.losses}</td><td>${p.goals}</td><td>${p.assists}</td><td>${p.style}</td></tr>`).join('')}</table>` : `<p>${tr('Belum ada pertandingan tercatat. Jadilah yang pertama.')}</p>`}<button class="btn" data-tutup>${tr('Tutup')}</button>`); }
  confirmLeave() { const h = this.G.room?.host, e = this.G.match?.cfg.endless && h, solo = !this.G.room?.code; this.open(`<h2>${e ? tr('Akhiri sesi endless?') : tr('Keluar dari pertandingan?')}</h2><p>${e ? (solo ? tr('Hasilnya langsung dihitung.') : tr('Semua pemain kembali ke room.')) : solo ? tr('Hasil pertandingan ini tidak dicatat.') : h ? tr('Kamu tuan rumah, jadi pertandingan ini berakhir untuk semua pemain.') : tr('Bot akan menggantikanmu sampai pertandingan selesai.')}</p><div class="baris"><button class="btn p" data-tutup>${tr('Lanjut Main')}</button><button class="btn m" id="ya">${tr(e ? 'Akhiri' : 'Keluar')}</button></div>`); $('#ya').onclick = () => { this.dlg.close(); this.leave(); }; }
  result(m, pl, me) {
    this.usai = true; // iklan aplikasi tampil setelah hasil pertandingan ditutup
    const aku = pl[me].team, top = (k) => { const r = [...m.rows].sort((a, b) => b[k] - a[k])[0]; return r[k] > 0 ? r : null; }, piala = [[tr('Top Skor'), top('gol'), (r) => tr('{0} gol', r.gol)], [tr('Raja Gaya'), top('gaya'), (r) => tr('{0} poin', r.gaya)], [tr('Raja Rusuh'), top('dmg'), (r) => tr('{0} serangan', r.dmg)]];
    const head = m.team < 0 ? tr('Sesi selesai') : m.team === aku ? tr('Timmu menang!') : tr(`Tim ${NT[m.team]} menang`), lv = m.lv, Q = lv && LEVEL[lv - 1], lulus = lv && m.team === aku, raih = this.app && (!lv || lulus) && !this.G.room?.code && !m.endless && m.team === aku, rows = (t) => [...m.rows].filter((r) => r.team === t).sort((a, b) => a.gk - b.gk || b.gol - a.gol || b.gaya - a.gaya).map((r) => `<tr class="${r.slot === me ? 'aku' : ''}"><td>${esc(r.name)} <small>${tr(CHAR[r.char].role)}${r.gk ? tr(', kiper, {0} tepisan', r.tepis) : ''}</small></td><td>${r.gol}</td><td>${r.assist}</td><td>${r.gaya}</td><td>${r.rebut}</td><td>${'<i class="kk"></i>'.repeat(r.kuning)}${'<i class="kk m"></i>'.repeat(r.merah)}</td></tr>`).join('');
    this.open(`<div class="menang">${head}</div><div class="skorakhir"><span style="color:${TIM[0]}">${tr('Merah')} ${m.sc[0]}</span><i>:</i><span style="color:${TIM[1]}">${m.sc[1]} ${tr('Biru')}</span></div>${m.how === 'GOL EMAS' ? `<p><b>${tr('Ditentukan lewat gol emas')}</b></p>` : ''}${Q ? `<p class="lulus ${lulus ? 'ya' : ''}"><b>${lulus ? tr('Level {0} selesai!', lv) : tr('Level {0} belum berhasil.', lv)}</b> ${lulus ? '' : tr('Coba lagi, tidak ada batas percobaan.')}</p>` : ''}${raih ? `<p id="hadiah">${tr(lv ? (m.tercatat ? 'Menyimpan kemenangan…' : 'Kemenangan tidak tercatat karena internet mati saat pertandingan dimulai.') : m.tercatat ? 'Menyimpan medali…' : 'Medali tidak tercatat karena internet mati saat pertandingan dimulai.')}</p>` : ''}
      <div class="piala">${piala.map(([n, r, f]) => `<div><small>${n}</small><b>${r ? esc(r.name) : tr('Tidak ada')}</b><span>${r ? f(r) : '-'}</span></div>`).join('')}</div>
      <table><tr><th>${tr('Pemain')}</th><th>${tr('Gol')}</th><th>${tr('Umpan')}</th><th>${tr('Gaya')}</th><th>${tr('Rebut')}</th><th>${tr('Kartu')}</th></tr>${[0, 1].map((t) => `<tr class="pem"><td colspan="6" style="color:${TIM[t]}">${tr(`Tim ${NT[t]}`)}</td></tr>${rows(t)}`).join('')}</table><div class="baris">${Q ? `<button class="btn p" id="ulang">${tr(lulus ? 'Main Lagi' : 'Coba Lagi')}</button>` : ''}<button class="btn m" data-tutup>${this.G.room?.code ? tr('Kembali ke Room') : tr('Lanjut')}</button></div>`); if (Q) $('#ulang').onclick = async () => { this.usai = false; this.dlg.close(); await this.hasilDitutup(); this.baru = null; this.mulaiLevel(lv); };
    clearTimeout(this.tm); if (raih && m.tercatat) this.tm = setTimeout(() => { const e = $('#hadiah'); if (e) e.textContent = tr(lv ? 'Kemenangan belum tersimpan. Nyalakan internet dan jangan tutup aplikasi.' : 'Medali belum tersimpan. Nyalakan internet dan jangan tutup aplikasi.'); }, 8000);
  }

  // ---------- HUD
  startMatch(m) {
    this.intip = null; this.usai = false; this.dlg.close(); $('#menu').hidden = true; $('#hud').hidden = false; $('#bKeluar').hidden = false; document.body.classList.add('main'); $('#besar').innerHTML = ''; document.querySelectorAll('.angkat').forEach((e) => e.remove()); $('#tags').innerHTML = ''; this.pops = []; $('#mash').hidden = true; $('#skip').textContent = tr('Lewati'); $('#kartu').hidden = true; $('#papan').hidden = true; $('#kontrol').style.visibility = 'hidden'; this.jt = this.ht = null;
    const K = $('#kartu'), laju = LEVEL[m.cfg?.lv - 1]?.laju ?? [1, 1], kar = (i) => { const p = m.players[i]; return `<div class="krt ${i === m.me ? 'aku' : ''}" style="--w:${TIM[p.team]}"><header><b>${esc(p.name)}</b><em class="kk" hidden></em><small></small>${laju[p.team] !== 1 ? `<em class="x2">x${laju[p.team] === 0.5 ? '½' : laju[p.team]}</em>` : ''}</header><div class="bar"><u></u><i></i></div><div class="met"><i></i></div>${medali(p.medali)}</div>`; }; K.innerHTML = `<div class="sisi">${[0, 1, 2].map(kar).join('')}</div><span></span><div class="sisi kanan">${[3, 4, 5].map(kar).join('')}</div>`;
    this.kr = [...K.querySelectorAll('.krt')].map((e) => ({ e, hp: $('.bar i', e), gh: $('.bar u', e), mt: $('.met i', e), kk: $('.kk', e), sm: $('small', e) }));
    this.tg = m.players.map((p, i) => { const d = document.createElement('div'); d.innerHTML = esc(p.name) + medali(p.medali); d.className = i === m.me ? 'aku' : p.gk ? 'kiper' : ''; d.style.color = p.team ? '#8fc0ff' : '#ff9b94'; $('#tags').append(d); return d; });
  }
  endMatch() { $('#menu').hidden = false; $('#hud').hidden = true; $('#bKeluar').hidden = true; document.body.classList.remove('main'); $('#tags').innerHTML = ''; this.tg = null; this.pops = []; if (!this.G.room) this.home(); }
  entrance(t, l, k) { const e = $('#masuk'); e.hidden = true; $('#kartu').hidden = $('#papan').hidden = t !== null; $('#kontrol').style.visibility = t !== null ? 'hidden' : ''; if (t === null) return; void e.offsetWidth; e.hidden = false; e.style.setProperty('--w', TIM[t]); $('h2', e).textContent = tr(`Tim ${NT[t]}`); $('p', e).innerHTML = tr('{0}. Kiper: {1}', l.map((p) => esc(p.name) + medali(p.medali)).join(', '), esc(k.name)); }
  rusuh(on) { document.body.classList.toggle('rusuh', on); $('#amuk').hidden = !on; }
  hud(s, m) {
    const fight = s.ph === 'fight', me = s.f[m.me], set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    this.kr.forEach((k, i) => { const r = s.f[i], h = r[12] / m.players[i].max; k.hp.style.transform = k.gh.style.transform = `scaleX(${h})`; k.mt.style.transform = `scaleX(${r[14] / 100})`; set(k.sm, r[21] ? `⚽${r[21] > 1 ? r[21] : ''}` : ''); const kw = r[24] > 0 ? 'm' : r[23] ? 'k' : ''; k.kk.hidden = !kw; k.kk.classList.toggle('m', kw === 'm'); set(k.kk, kw === 'm' ? String(r[24]) : ''); k.e.classList.toggle('luar', kw === 'm'); k.e.classList.toggle('penuh', r[14] >= 100); k.e.classList.toggle('bola', s.b[3] === i); });
    const t = Math.ceil(s.T), jam = s.em ? tr('GOL EMAS') : m.cfg.endless ? '∞' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, j = `${s.sc}|${jam}`; if (this.jt !== j) { this.jt = j; const p = $('#papan'); $('.sm', p).textContent = s.sc[0]; $('.sb', p).textContent = s.sc[1]; $('.jam', p).textContent = jam; p.classList.toggle('genting', !m.cfg.endless && !s.em && s.T <= 15); p.classList.toggle('emas', !!s.em); }
    if (fight) set($('#amuk b'), `0:${String(s.rt).padStart(2, '0')}`); const pn = me[6] === 'pinned'; $('#mash').hidden = !pn; if (pn) $('#mash i').style.transform = `scaleX(${me[19]})`; const bs = $('.k-s'); bs.style.setProperty('--m', me[14] / 100); bs.classList.toggle('penuh', me[14] >= 100);
    // label tombol & petunjuk mengikuti keadaan
    const st = me[6], has = s.b[3] === m.me, sup = me[18] & 32, char = m.players[m.me].char; let L, hint = '';
    if (fight) {
      const dekat = s.f.some((o, i) => m.players[i].team !== m.players[m.me].team && o[6] === 'down' && Math.hypot(o[0] - me[0], o[2] - me[2]) < 1.5), ambil = !me[15] && s.it.some((i) => i[6] < 0 && !i[7] && Math.hypot(i[2] - me[0], i[4] - me[2]) < 1.15), u = me[15] ? 'Taruh' : dekat ? 'Pin' : ambil ? 'Ambil' : 'Aksi'; L = [me[15] ? 'Hajar' : 'Pukul', me[15] ? 'Lempar' : 'Banting', 'Tangkis', u, 'Jurus', 'Ejek'];
      if (st === 'lock') hint = me[8] === 'a' ? `<kbd>K</kbd>${tr('Banting (+ arah)')}<kbd>J</kbd>${tr('Lutut')}` : `<kbd>L</kbd>${tr('Balik kuncian')}`; else if (st === 'down') hint = `<kbd>J</kbd>${tr('Cepat bangun')}`; else if (st === 'free') hint = `<kbd>J</kbd>${tr(L[0])}<kbd>K</kbd>${tr(L[1])}<kbd>L</kbd>${tr('Tangkis')}${u !== 'Aksi' ? `<kbd>I</kbd>${tr({ Pin: 'Pin lawan', Ambil: 'Ambil barang', Taruh: 'Taruh barang' }[u])}` : ''}${me[14] >= 100 ? `<kbd>${tr('Spasi')}</kbd>${tr(CHAR[char].special)}` : ''}`;
    } else { const naik = !has && s.b[3] < 0 && s.b[1] > 0.6 && Math.hypot(s.b[0] - me[0], s.b[2] - me[2]) < 4; L = has ? [sup ? 'SUPER!' : 'Tembak', 'Oper', 'Lambung', 'Gaya', 'Spesial', 'Timang'] : [naik ? 'Sundul' : 'Rebut', 'Minta', 'Jaga', naik ? 'Salto' : 'Sleding', 'Spesial', 'Ejek']; if (st === 'keluar') hint = tr('Kartu merah. Kamu masuk lagi dalam {0} detik jam main.', me[24]); else if (s.ph === 'main' && st === 'free') hint = has ? `<kbd>J</kbd>${tr(sup ? 'TEMBAKAN SUPER!' : 'Tembak')}<kbd>K</kbd>${tr('Oper')}<kbd>L</kbd>${tr('Lambung')}<kbd>I</kbd>${tr('Gaya')}${me[14] >= 100 ? `<kbd>${tr('Spasi')}</kbd>${tr(SPESIAL[char].name)}` : ''}` : naik ? `<kbd>J</kbd>${tr('Tahan: sundul / salto')}<kbd>I</kbd>${tr('Salto')}` : `<kbd>J</kbd>${tr('Rebut (tahan)')}${s.b[3] >= 0 && m.players[s.b[3]].team === m.players[m.me].team ? `<kbd>K</kbd>${tr('Minta bola')}` : `<kbd>L</kbd>${tr('Jaga')}<kbd>I</kbd>${tr('Sleding')}`}`; }
    ['a', 'g', 'b', 'u', 's', 't'].forEach((k, i) => set(k === 's' ? $('.k-s span') : $('.k-' + k), tr(L[i]))); $('.k-a').classList.toggle('super', !!(has && sup)); if (this.ht !== hint) { this.ht = hint; $('#hint').innerHTML = hint; $('#hint').classList.toggle('hukum', st === 'keluar'); }
  }
  big(t, d = 1.1, cls = '') { const e = document.createElement('div'); e.className = cls; e.style.setProperty('--d', d + 's'); e.textContent = t; const b = $('#besar'); if (!cls.includes('kecil')) b.innerHTML = ''; else b.querySelectorAll('.kecil').forEach((x) => x.remove()); b.append(e); setTimeout(() => e.remove(), d * 1000); }
  kartu(n, merah, dua) { const e = document.createElement('div'); e.className = 'angkat' + (merah ? ' m' : ''); e.innerHTML = `<i></i><span><b>${tr(merah ? 'Kartu merah' : 'Kartu kuning')}</b><small>${esc(n)}${merah ? (dua ? tr(' (kuning kedua)') : '') + tr(', keluar 60 detik') : ''}</small></span>`; $('#hud').append(e); setTimeout(() => e.remove(), 2400); }
  move(n, t) { this.big(n ? `${n}: ${t}` : t, 1.5, 'kecil'); }
  dmg(x, y, z, v, big) { if (this.pops.length > 14) this.pops.shift().e.remove(); const e = document.createElement('span'); e.textContent = v; if (big === 2) e.className = 'gaya'; else if (big || v >= 8) e.className = 'besar'; $('#tags').append(e); this.pops.push({ e, x: x + (Math.random() - 0.5) * 0.3, y, z, t: 0, d: big ? 1.15 : 0.8 }); }
  frame(G, dt) {
    if (!this.tg) return; const show = G.snap && G.ph !== '' && !G.ph.startsWith('masuk'); G.f.forEach((f, i) => { const d = this.tg[i]; if (!d) return; if (!show || !f.visible || !f.row) { d.style.display = 'none'; return; } const h = f.body.sol.wp[4], [x, y, z] = this.project(f.mesh.position.x, f.mesh.position.y + Math.max(0.5, h[1]) + 0.4, f.mesh.position.z); d.style.display = z > 0 && z < 1 ? '' : 'none'; d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; });
    this.pops = this.pops.filter((p) => { p.t += dt; if (p.t > p.d) { p.e.remove(); return false; } const [x, y] = this.project(p.x, p.y + p.t * 0.7, p.z); p.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.15 - p.t) * 5})`; p.e.style.opacity = p.t > p.d - 0.3 ? (p.d - p.t) / 0.3 : 1; return true; });
  }
}
