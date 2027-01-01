// Titik masuk client: koneksi, render loop, kamera siaran, efek dari event, HUD.
import { Engine, Scene, FreeCamera, Vector3, DefaultRenderingPipeline, Matrix, Viewport, MeshBuilder, StandardMaterial, FresnelParameters, Color3 } from './bjs.js';
import { Arena } from './arena.js';
import { Props } from './props.js';
import { Fx } from './fx.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Fighter } from './fighter.js';
import { Bola } from './bola.js';
import { loadGeom, kualitas } from './body.js';
import { rompi } from './rompi.js';
import { UI, $ } from './ui.js';
import { Net } from './jaringan.js';
import { APP, SERVER } from './app.js';
import { tr, bahasa, negaraAwal } from './bahasa.js';
import { CHAR, CHARS } from '../shared/characters.js';
import { ITEMS, PAIRS, HL, T_MASUK } from '../shared/moves.js';
import { TRIK, SPESIAL } from '../shared/gaya.js';
import { LEVEL } from '../shared/petualangan.js';
import { clamp, lerp } from '../shared/m3.js';

const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1, low = localStorage.ksGrafis ? localStorage.ksGrafis === 'ringan' : touch;
document.body.classList.toggle('sentuh', touch); kualitas(low);
await Promise.race([Promise.all(['400 40px Lilita', '700 18px Barlow'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]);
const canvas = $('#c'), engine = new Engine(canvas, !low, { stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }, false), scene = new Scene(engine);
scene.skipPointerMovePicking = true; scene.autoClear = true; scene.blockMaterialDirtyMechanism = false;
let scale = low ? Math.max(1, 1 / Math.min(devicePixelRatio, 1.6)) : 1 / Math.min(devicePixelRatio, 1.5); engine.setHardwareScalingLevel(scale);
const cam = new FreeCamera('kam', new Vector3(0, 3, -8), scene); cam.minZ = 0.15; cam.maxZ = 170; cam.fov = 0.8; cam.inputs.clear();
if (!low) { const p = new DefaultRenderingPipeline('pl', false, scene, [cam]); p.samples = 4; p.fxaaEnabled = false; p.bloomEnabled = true; p.bloomThreshold = 0.86; p.bloomWeight = 0.24; p.bloomKernel = 48; p.bloomScale = 0.5; p.imageProcessing.toneMappingEnabled = true; p.imageProcessing.toneMappingType = 1; p.imageProcessing.exposure = 1.12; p.imageProcessing.contrast = 1.16; p.imageProcessing.vignetteEnabled = true; p.imageProcessing.vignetteWeight = 1.4; }
else { const i = scene.imageProcessingConfiguration; i.toneMappingEnabled = true; i.toneMappingType = 1; i.exposure = 1.12; i.contrast = 1.14; }
const arena = new Arena(scene, low), props = new Props(scene, (m) => { arena.cast(m); }), fx = new Fx(scene, low), audio = new Audio(), bola = new Bola(scene, low, (m) => arena.cast(m));

const G = { me: null, room: null, match: null, f: [], items: new Map(), snap: null, snapAt: 0, shake: 0, look: new Vector3(0, 1, 0), eye: new Vector3(0, 2, -5), prev: null, prevId: null, load: 0, ph: '', focus: null, focusT: 0, time: 0, kam: 0, rus: 0 };

// ---------- koneksi (lihat jaringan.js). Pesannya sama, baik perangkat ini tuan rumah maupun tamu
const PESAN = {
  s: onSnap, go: startMatch, end: onEnd, me: (q) => { G.me = q; ui.me(q); }, tamat: (q) => ui.tamatBaru(q), room: (q) => { G.room = q; bahasa(q.cfg.lang); if (!G.match) ui.room(q); }, medali: (q) => { if (q.medali && G.me) G.me.medali = q.medali; ui.medaliBaru(q); }, err: (q) => { ui.toast(q.msg); ui.err(q.msg); },
  out: (q) => { G.room = null; ui.bahasaSendiri(); if (G.match) endMatch(); else ui.home(); if (q.msg) ui.toast(q.msg); }, left: (q) => ui.toast(tr('{0} keluar. Bot menggantikannya.', q.name)), skip: (q) => { $('#skip').textContent = tr('Menunggu {0}/{1}', q.n, q.of); },
};
// tombol kembali di Android: true = sudah ditangani, false = aplikasi boleh diciutkan
window.ksKembali = () => { if (ui.dlg.open) ui.dlg.close(); else if (G.match) ui.confirmLeave(); else if ($('#balik')) $('#balik').click(); else if (G.room) send({ t: 'leave' }); else return false; return true; };
let net; const send = (o) => net.send(o), token = (localStorage.ksToken ??= crypto.getRandomValues(new Uint32Array(4)).join('-'));

// ---------- menu: pratinjau karakter di tengah lapangan
async function preview(id) {
  if (G.prevId === id) return; G.prevId = id; const k = ++G.load, g = await loadGeom(id); if (k !== G.load || G.match) return; G.prev?.dispose(); const f = (G.prev = new Fighter(scene, id, g, props)); arena.cast(f.mesh); f.mesh.receiveShadows = true; f.n = 0; f.rahasia = !ui.boleh(id); if (f.rahasia) { f.mesh.material = (G.siluet ??= siluet()); f.mesh.useVertexColors = false; } showRow(f, f.rahasia ? 'free' : 'show'); ui.papanNama(f.rahasia ? null : id); arena.fokus(0, 0); bola.diam(0.62, -0.25);
}
// karakter yang masih terkunci tampil sebagai bayangan hitam bertepi ungu
function siluet() { const m = new StandardMaterial('siluet', scene); m.disableLighting = true; m.emissiveColor = new Color3(0.5, 0.2, 0.85); m.emissiveFresnelParameters = new FresnelParameters({ leftColor: new Color3(1, 1, 1), rightColor: new Color3(0.015, 0.01, 0.03), power: 2.4, bias: 0.05 }); return m; }
const baris = (x, z, yaw, st, mv, n, f) => [x, 0, z, yaw, 0, 0, st, 0, mv, -1, n, 0, f.c.hp, 100, 0, 0, 'u', 1, 4, 0, 0, 0, 0];
function showRow(f, st, mv = '') { f.feed(baris(0, 0, Math.PI - 0.25, st, mv, ++f.n, f), 0); f.pt = 0; }
if (APP) negaraAwal(await APP.negara());
const ui = new UI({ send, audio, preview: (id) => { preview(id); }, stage: (id) => { if (id !== 'acak') arena.theme(id); }, G, low, pastikan: () => net.pastikan(), sambungan: () => net.ws.readyState, leave: () => { const st = G.match && G.room?.host && G.match.cfg.endless; const main = !!G.match; send({ t: st ? 'stop' : 'leave' }); if (main && !st) APP?.iklan(); }, app: APP, hasilDitutup: async () => { if (!G.match) await APP?.iklan(); }, papanNama: (id) => !id ? arena.tron('? ? ?', tr('Karakter rahasia').toUpperCase(), '#8a3ffc') : arena.tron(CHAR[id].name.toUpperCase(), tr(CHAR[id].role).toUpperCase(), CHAR[id].color) });
const siapkanIklan = () => APP?.siapkanIklan().then((v) => { ui.privasi = v; if ($('#privasi')) $('#privasi').hidden = !v; }); siapkanIklan();
const input = new Input(document.body);
addEventListener('pointerdown', () => audio.init(), { capture: true }); addEventListener('keydown', (e) => { audio.init(); if (G.match && G.snap?.ph === 'masuk' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); send({ t: 'skip' }); } }, { capture: true });
$('#skip').onclick = () => send({ t: 'skip' });

// ---------- pertandingan
const TIM = [new Color3(1, 0.16, 0.14), new Color3(0.14, 0.42, 1)], ringMat = [0, 1, 2].map((i) => { const m = new StandardMaterial('tim' + i, scene); m.disableLighting = true; m.emissiveColor = TIM[i] ?? new Color3(1, 0.86, 0.15); m.zOffset = -2; return m; });
// layar tidak boleh mati saat bertanding: kalau tuan rumah tertidur, pertandingan semua pemain ikut berhenti
let kunci = null; async function layar(v) { if (!v) { kunci?.release().catch(() => {}); kunci = null; } else try { kunci = await navigator.wakeLock?.request('screen'); if (!G.match) layar(false); } catch { /* tidak didukung */ } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && G.match) layar(true); });
async function startMatch(m) {
  layar(true); siapkanIklan(); audio.init(); audio.diam(); G.mulai = false; G.match = m; G.snap = null; G.ph = ''; G.load++; G.prev?.dispose(); G.prev = null; G.prevId = null; clearMatch(); bola.show(false); arena.theme(m.cfg.arena); arena.tron('KUNUHA', 'STREET SOCCER', '#e2312d'); ui.startMatch(m); input.enable(true);
  const geo = await Promise.all(m.players.map((p) => loadGeom(p.char))); if (G.match !== m) return;
  G.f = m.players.map((p, i) => {
    const f = new Fighter(scene, p.char, geo[i], props); f.idx = i; f.info = p; f.kiper = p.gk; if (m.cfg.rompi !== false) f.rompi = rompi(scene, f.body, geo[i], p.team, p.gk ? 1 : [7, 10, 9][i % 3]); arena.cast(f.mesh); f.mesh.receiveShadows = true; f.setVisible(false); f.n = 0;
    const r = MeshBuilder.CreateTorus('cincin', { diameter: 0.92, thickness: 0.085, tessellation: 28 }, scene); r.scaling.y = 0.12; r.material = ringMat[p.team]; r.isPickable = false; f.ring = [r]; if (i === m.me) { const q = MeshBuilder.CreateTorus('cincin', { diameter: 1.14, thickness: 0.07, tessellation: 28 }, scene); q.scaling.y = 0.12; q.material = ringMat[2]; q.isPickable = false; f.ring.push(q); } return f;
  });
}
function clearMatch() { for (const f of G.f) { for (const r of f.ring) r.dispose(); f.dispose(); } G.f = []; for (const i of G.items.values()) i.dispose(); G.items.clear(); fx.clear(); ui.rusuh(false); }
function endMatch() { arena.padam(false); G.match = null; G.snap = null; clearMatch(); layar(false); audio.stopMusic(); audio.hush = false; audio.diam(); input.enable(false); ui.endMatch(); G.prevId = null; preview(ui.sel); }
function onEnd(m) { m.level = G.match?.cfg.level; m.lv = G.match?.cfg.lv; m.tercatat = !!net.host?.tercatat; const players = G.match?.players, me = G.match?.me; endMatch(); if (players) ui.result(m, players, me); if (G.room) ui.room({ ...G.room, play: false }); }
function onSnap(s) {
  if (!G.match) return; G.snap = s; G.snapAt = performance.now(); if (!G.f.length) return;
  for (const it of s.it) { let m = G.items.get(it[0]); if (!m || m.type !== it[1]) { m?.dispose(); m = props.item(it[1]); m.x = it[2]; m.y = it[3]; m.z = it[4]; G.items.set(it[0], m); } m.row = it; } const ids = new Set(s.it.map((i) => i[0])); for (const [id, m] of G.items) if (!ids.has(id)) { m.dispose(); G.items.delete(id); }
  fx.sync(s.bl, s.p, props); if (s.ph === 'masuk') { masuk(s); return; } if (s.ph !== G.ph) babak(s.ph, G.ph, s); if (!!s.gl !== arena.gelap) listrik(!!s.gl);
  s.f.forEach((r, i) => G.f[i].feed(r, 0)); for (const e of s.e) event(e); ui.hud(s, G.match);
}
function babak(ph, old, s) {
  G.ph = ph; if (old === '' || old.startsWith('masuk')) { audio.stopMusic(); audio.hush = false; ui.entrance(null); skor(s); for (const f of G.f) { f.row = null; f.sq = -1; f.setVisible(true); } }
  if (ph === 'siap') { G.focusT = 0; if (old !== 'langgar') ui.big(tr('SIAP…'), 1.3); if (old === 'gol' || old === 'bubar') skor(s); }
}
const skor = (s) => arena.tron(`${s.sc[0]} - ${s.sc[1]}`, G.match.cfg.target ? tr('SIAPA CEPAT {0} GOL', G.match.cfg.target) : tr('MERAH  VS  BIRU'), '#1d4fbf');
// perkenalan: kamera menyusuri barisan kedua tim sambil masing-masing pemain bergaya
function masuk(s) {
  const tim = s.pt < T_MASUK / 2 ? 0 : 1; if (G.ph !== 'masuk' + tim) { const awal = !G.ph.startsWith('masuk'); G.ph = 'masuk' + tim; if (awal) { for (const f of G.f) f.setVisible(true); audio.perkenalan(G.f[G.match.me].id); } audio.react('cheer', 0.9); arena.hype = 1; const l = G.match.players.filter((p) => p.team === tim && !p.gk), k = G.match.players.find((p) => p.team === tim && p.gk); ui.entrance(tim, l, k); arena.tron(tim ? tr('TIM BIRU') : tr('TIM MERAH'), l.map((p) => p.name).join(' · ').toUpperCase(), tim ? '#1d4fbf' : '#e2312d'); audio.say(tr(tim ? 'Tim biru! {0}. Kipernya, {1}!' : 'Inilah tim merah! {0}. Kipernya, {1}!', l.map((p) => p.name).join(', '), k.name), { now: !tim, rate: 1.1 }); for (const x of [-6, 6]) fx.emit('conf', x, 3.4, 2, 30); G.kam = 0; }
  s.f.forEach((r, i) => { const f = G.f[i], aktif = f.info.team === tim, u = (s.pt % (T_MASUK / 2)) / (T_MASUK / 2), mau = aktif && (f.gk2 = u > 0.06 + (f.kiper ? 0.62 : (i % 3) * 0.17)) ? 'show' : 'free'; if (f.pst !== mau + tim) { f.pst = mau + tim; f.n++; f.mulai = s.pt; } f.feed([r[0], 0, r[2], r[3], 0, 0, mau, s.pt - f.mulai, '', -1, 1e5 + f.n, 0, f.c.hp, 100, 0, 0, 'u', 1, 4, 0, 0, 0, 0], 0); });
}

// ---------- event dari simulasi -> suara, partikel, guncangan, teks
const near = (x, z) => { const m = G.f[G.match.me]; return m ? clamp(1.2 - Math.hypot(m.x - x, m.z - z) / 18, 0.35, 1) : 1; };
const nama = (i) => G.f[i]?.info.name, timku = () => G.match.players[G.match.me].team, getar = (ms) => { if (touch) navigator.vibrate?.(ms); };
const aman = (ms, fn) => { const m = G.match; setTimeout(() => G.match === m && fn(), ms); };
function event(e) {
  const [k, a, b, c, d, g, h, i, j] = e, F = G.f, me = G.match.me, v = F[a];
  switch (k) {
    // ---------- sepak bola
    case 'peluit': if (a === 1) { audio.peluit(1); if (G.ph === 'main') { ui.big(tr('MAIN!'), 1); if (!G.mulai) { G.mulai = true; const L = LEVEL[G.match.cfg.lv - 1]; if (L) ui.big(tr(L.aturan), 3, 'kecil'); audio.sorak(4); audio.react('cheer', 0.9); arena.hype = 1; } } } else audio.peluit(a); break;
    case 'tembak': audio.tendang(b === 2 ? 1.4 : 1); fx.emit('dust', c, 0.1, g, 6); if (b === 2) { audio.slam(1.1); audio.fire(0.8); fx.ring(c, d - 0.1, g, 5); fx.emit('fire', c, d, g, 40); G.shake = Math.max(G.shake, 0.3); } audio.react('ooh', b ? 0.8 : 0.4); arena.hype += 0.25; break;
    case 'oper': audio.tendang(0.45 * near(v.x, v.z)); break;
    case 'kuasai': audio.tendang(0.22 * near(v.x, v.z)); if (a === me && !touch) break; if (a === me) getar(12); break;
    case 'dada': audio.slam(0.18); break;
    case 'minta': audio.grunt(170); if (v && a !== me && v.info.team === timku()) ui.dmg(v.x, 2.1, v.z, tr('OPER!'), 1); break;
    case 'pantul': audio.pantul(c * near(a, b)); break;
    case 'pagar': audio.pagar(d * near(a, c)); arena.getar(a, b, c, 0.12 + d * 0.4, 1.3); break;
    case 'tiang': audio.wep('gong'); ui.big(tr('TIANG!'), 1, 'kecil'); audio.react('ooh', 1); G.shake = Math.max(G.shake, 0.12); break;
    case 'rebut': audio.tendang(0.5); if (a === me) ui.dmg(v.x, 2, v.z, tr('DAPAT!'), 1); else if (b === me) getar(30); break;
    case 'potong': if (a === me) ui.dmg(v.x, 2, v.z, tr('POTONG!'), 1); break;
    case 'gagal': audio.whoosh(0); break;
    case 'sleding': audio.slam(0.5); fx.emit('dust', v.x, 0.1, v.z, 16); audio.react('ooh', 0.7); arena.hype += 0.2; G.shake = Math.max(G.shake, 0.1 * near(v.x, v.z)); break;
    case 'sapu': audio.tendang(0.6); break;
    case 'blok': audio.hit(0.4); ui.dmg(b, c + 0.3, d, tr('BLOK!'), 1); break;
    case 'terjang': audio.hit(1); if (v) { fx.emit('fire', v.x, 1, v.z, 16); ui.dmg(v.x, 1.9, v.z, tr('TERPENTAL!'), 1); } break;
    case 'trik': audio.whoosh(0); break;
    case 'gaya': if (a === me || d > 0) ui.dmg(v.x, 2.15, v.z, `${tr(TRIK[b].name).toUpperCase()}${d > 1 ? ` x${d}` : ''}`, 2); if (d) { audio.react('cheer', 0.5 + d * 0.15); arena.hype += 0.2; } break;
    case 'kecoh': audio.react('ooh', 0.7); if (F[b]) ui.dmg(F[b].x, 1.9, F[b].z, '?!', 1); arena.hype += 0.15; break;
    case 'tembok': if (a === me || b === me || Math.random() < 0.4) ui.dmg(F[b].x, 2.2, F[b].z, tr('SATU-DUA TEMBOK!'), 2); break;
    case 'udara': audio.react('ooh', 0.9); ui.move(nama(a), { salto: tr('TENDANGAN SALTO'), voli: tr('VOLI KERAS'), sundul: tr('SUNDULAN') }[b]); if (b === 'salto') { focus(a, 1.2); arena.hype += 0.4; } break;
    case 'spesial': { const id = v.id; ui.move(nama(a), tr(SPESIAL[id].name).toUpperCase(), 1); focus(a, 1.9); audio.react('cheer', 0.9); arena.hype += 0.4; gayaSuara(id, v); break; }
    case 'efek': gayaEfek(b, c, d, v); break;
    case 'siapsuper': if (a === me) ui.big(tr('TEMBAK SEKARANG!'), 1.2, 'kecil'); audio.fire(0.5); break;
    case 'super': if (v) { audio.grunt(90); focus(a, 0.9); } break;
    case 'deny': if (a === me) ui.move('', b ? tr('KUASAI BOLA DULU') : G.ph === 'fight' ? tr('JURUS BELUM PENUH') : tr('BAR GAYA BELUM PENUH')); break;
    case 'tepis': audio.slap(); audio.slam(0.5); ui.dmg(c, d + 0.4, g, tr('DITEPIS!'), 1); audio.react('ooh', 1); arena.hype += 0.3; fx.emit('spark', c, d, g, 12); break;
    case 'tangkap': audio.slap(); if (b >= 0) { ui.dmg(v.x, 2.2, v.z, tr('DITANGKAP!'), 1); audio.react('ooh', 0.6); } break;
    case 'gkspesial': ui.move(nama(a), tr(SPESIAL[v.id].name).toUpperCase(), 1); focus(a, 1.1); gayaEfek(v.id, v.x, v.z, v); fx.emit('spark', v.x, 1.2, v.z, 24); audio.whoosh(1); break; // penyelamatan super memakai efek khas karakternya
    // ---------- pelanggaran & kartu
    case 'langgar': audio.sorak(4.5); audio.react('boo', 1); arena.hype = 1; ui.big(tr('PELANGGARAN!'), 1.3, 'merah'); ui.big(tr('{0} menyapu kaki {1}', nama(a), nama(b)), 1.3, 'kecil'); focus(a, 3.6); if (b === me) getar([40, 40, 80]); audio.say(tr('Pelanggaran!'), { now: true, rate: 1.2 }); break;
    case 'kartu': { const m = b === 2; audio.sorak(2.5); audio.whistle(); audio.react(m ? 'ooh' : 'boo', 0.9); ui.kartu(nama(a), m, c); arena.tron(m ? tr('KARTU MERAH') : tr('KARTU KUNING'), nama(a).toUpperCase(), m ? '#c01510' : '#b98a00'); audio.say(tr(m ? 'Kartu merah! {0} keluar lapangan!' : 'Kartu kuning untuk {0}.', nama(a)), { rate: 1.15 }); if (a === me) getar(m ? 200 : 80); break; }
    case 'bebas': ui.big(tr('TENDANGAN BEBAS'), 1.4, v.info.team === timku() ? 'kecil' : 'kecil merah'); skor(G.snap); break;
    case 'kembali': ui.move(nama(a), tr('MASUK LAGI')); break;
    case 'emas': ui.big(tr('GOL EMAS!'), 2); ui.big(tr('siapa cepat dia menang'), 2, 'kecil'); audio.say(tr('Seri! Gol emas! Siapa cepat, dia menang!'), { now: true }); audio.react('cheer', 1); arena.hype = 1.2; break;
    case 'gol': gol(a, b, c, d, g, h, i, j); break;
    case 'menang': { const w = F.filter((f) => f.info.team === a), aku = timku() === a; aman(Math.max(900, audio.sisaGol() + 50), () => { audio.juara(); ui.big(aku ? tr('TIMMU MENANG!') : a ? tr('BIRU MENANG!') : tr('MERAH MENANG!'), 4, aku ? '' : 'merah'); audio.say(tr(a ? 'Pertandingan selesai! Tim biru menang!' : 'Pertandingan selesai! Tim merah menang!'), { now: true }); arena.tron(a ? tr('BIRU JUARA') : tr('MERAH JUARA'), G.snap.sc.join(' - '), a ? '#1d4fbf' : '#e2312d'); }); const top = w.reduce((p, q) => (q.row[21] * 100 + q.row[22] > p.row[21] * 100 + p.row[22] ? q : p)); focus(top.idx, 9); audio.react('cheer', 1); arena.hype = 1.5; audio.music(top.id); for (let z = 0; z < 6; z++) aman(500 + z * 700, () => { for (const q of w) if (!q.kiper) fx.emit('conf', q.x, 3, q.z, 22); }); break; }
    // ---------- RUSUH!
    case 'ricuh': { G.focusT = 0; audio.hush = true; audio.sorak(4); audio.react('ooh', 1); audio.peluit(1); ui.big(a >= 0 ? `${nama(a)} vs ${nama(b)}!` : tr('ADA YANG NYOLOT!'), 1.9, 'kecil'); if (a >= 0) focus(b, 2.2); else focus(Math.floor(Math.random() * 6), 2.2); G.shake = 0.25; const y = [tr('Woi! Apa-apaan itu!'), tr('Lho, lho, lho! Kok dorong-dorongan!'), tr('Aduh, mulai panas ini!')]; audio.say(y[Math.floor(Math.random() * 3)], { now: true, rate: 1.2 }); for (let q = 0; q < 8; q++) aman(q * 230, () => { const f = F[q]; fx.emit('spark', f.x, 2.1, f.z, 5); audio.grunt(90 + q * 14); }); break; }
    case 'rusuh': audio.hush = false; ui.rusuh(true); ui.big(tr('RUSUH!'), 2.2, 'merah'); ui.big(tr('hajar dulu, bola belakangan'), 2.2, 'kecil'); arena.tron(tr('RUSUH!'), tr('GOL TIDAK DIHITUNG'), '#ff2a1a'); audio.sirene(); audio.musik2(); audio.say(tr('Rusuh! Rusuh! Semua turun tangan!'), { now: true, rate: 1.25 }); audio.react('cheer', 1); arena.hype = 1.6; G.shake = 0.5; G.focusT = 0; getar([60, 40, 120]); break;
    case 'bubar': { ui.rusuh(false); audio.stopMusic(); const w = a ? tr('BIRU MENANG RIBUT') : tr('MERAH MENANG RIBUT'); ui.big(tr('BUBAR! BUBAR!'), 1.9); ui.big(a < 0 ? tr('ributnya imbang, main lagi') : `${w}: ${tr('Bar Gaya')} +35`, 2.3, 'kecil'); audio.say(tr('Bubar, bubar! Main bola lagi!'), { now: true, rate: 1.15 }); G.focusT = 0; break; }
    // ---------- perkelahian 
    case 'hit': { const o = F[i], at = F[j], p = clamp(h / 10, 0.1, 1); if (o && at) { const l = Math.hypot(o.x - at.x, o.z - at.z) || 1; o.jolt((o.x - at.x) / l, (o.z - at.z) / l, p); if (o.st === 'lock') { o.kn = at.kn = 0.42; o.kt = at.kt = 0; } } if (d !== 'slam') audio.hit(p * near(a, c)); if (p > 0.35 || Math.random() < 0.4) audio.grunt(o?.id === 'dokter' ? 190 : 125); fx.emit('sweat', a, b, c, 5 + p * 10); if (p > 0.4) fx.emit('spark', a, b, c, 6); if (h > 0) ui.dmg(a, b + 0.35, c, h); arena.hype += p * 0.16; G.shake = Math.max(G.shake, p * (i === me || j === me ? 0.1 : 0.04)); if (p > 0.55) audio.react(Math.random() < 0.5 ? 'ooh' : 'cheer', 0.6); if (i === me) getar(18 + p * 30); break; }
    case 'slam': audio.slam(d * near(a, c)); fx.emit('dust', a, b + 0.08, c, 8 + d * 14); G.shake = Math.max(G.shake, d * 0.17 * near(a, c)); if (d > 0.8) { audio.react('ooh', 0.9); arena.hype += 0.35; } break;
    case 'whoosh': audio.whoosh(['upper', 'line', 'dkick', 'wswing', 'wsmash', 'throw'].includes(d)); break;
    case 'blocked': audio.nz({ f: 900, f2: 300, g: 0.35, d: 0.08 }); fx.emit('spark', a, b, c, 10); if (d) { ui.dmg(a, b + 0.4, c, tr('TANGKIS!'), 1); audio.react('ooh', 0.6); } break;
    case 'wep': audio.wep(ITEMS[d]?.snd); fx.emit('spark', a, b, c, 18); G.shake = Math.max(G.shake, 0.12); audio.react('ooh', 1); arena.hype += 0.3; break;
    case 'break': audio.wep(ITEMS[d]?.snd); audio.crack(); fx.emit('chip', a, b, c, 34); audio.react('cheer', 1); arena.hype += 0.4; break;
    case 'clank': audio.nz({ f: 1900, g: 0.25, d: 0.08, rev: true }); break;
    case 'place': case 'pick': audio.nz({ f: 1300, g: 0.18, d: 0.06 }); break;
    case 'lift': if (a === me || b === me) ui.move(nama(a), PAIRS[c].name); audio.grunt(105); arena.hype += 0.2; break;
    case 'reversal': if (a === me) ui.move(nama(a), tr('MEMBALIK KUNCIAN')); audio.react('ooh', 0.8); break;
    case 'grab': audio.nz({ f: 600, g: 0.22, d: 0.07 }); break;
    case 'pin': if (a === me || b === me) ui.move(nama(a), tr('MENINDIH')); arena.hype += 0.3; break;
    case 'count': audio.slam(0.4); break;
    case 'pinwin': audio.react('cheer', 1); if (v) ui.dmg(v.x, 2, v.z, 'PIN!', 1); break;
    case 'ko': if (v) ui.dmg(v.x, 1.6, v.z, tr('PINGSAN!'), 1); audio.react('ooh', 1); arena.hype += 0.4; break;
    case 'spc': if (a === me || Math.random() < 0.5) ui.move(nama(a), tr(v.c.special).toUpperCase(), 1); audio.react('cheer', 0.9); arena.hype += 0.4; if (v.id === 'dokter') audio.laugh(); if (v.id === 'menteri') { audio.say(tr('Tolong diperiksa semua!'), { rate: 1.25, pitch: 1 }); aman(380, () => { audio.kertas(0.8); fx.emit('kertas', v.x, 2.3, v.z, 16); fx.terbang(props.make('map'), () => [v.x, 2.1, v.z], () => [v.x + Math.sin(v.yaw) * 1.5, 8, v.z + Math.cos(v.yaw) * 1.5], 0.6, 0); }); } if (v.id === 'presiden') audio.say(tr('Pengawal, bereskan!'), { rate: 1.2, pitch: 0.8 }); break;
    case 'taunt': audio.react(Math.random() < 0.6 ? 'cheer' : 'boo', 0.6); if (['polisi', 'parkir'].includes(v?.id)) aman(650, () => audio.whistle()); if (v?.id === 'dokter') aman(1400, () => audio.laugh()); break;
    case 'whistle': audio.whistle(); if (v) fx.ring(v.x, v.y + 1.4, v.z, 9); break;
    case 'belly': fx.ring(a, b - 0.3, c, 4); audio.slam(0.8); break;
    case 'inject': if (v) fx.emit('green', v.x, v.y + 1.1, v.z, 26); audio.nz({ f: 2600, f2: 900, g: 0.4, d: 0.3 }); break;
    case 'money': uang(v); break;
    case 'fire': audio.fire(1.1); break;
    case 'quake': audio.slam(1.2); audio.crack(); fx.ring(a, b, c, d ? 8 : 5.5); fx.emit('dust', a, b + 0.1, c, d ? 60 : 34); G.shake = d ? 0.6 : 0.42; break;
    case 'oil': minyak(v); break;
    case 'motor': if (b === 2) lori(v); else audio.motor(1.7, b); break;
    case 'slap': audio.slap(); fx.emit('sweat', a, b, c, 8); break;
    case 'palak': { const p = F[b]; audio.coin(); if (v && p) for (let q = 0; q < 3; q++) aman(q * 110, () => fx.emit('money', lerp(v.x, p.x, q / 3), 1.6, lerp(v.z, p.z, q / 3), 18)); if (c > 0 && v) ui.dmg(v.x, 2, v.z, tr('-{0} GAYA', c), 1); break; }
    case 'priit': audio.whistle(); aman(380, () => audio.whistle()); if (v) fx.ring(v.x, v.y + 1.4, v.z, 10); audio.say(tr('Terus, terus, terus!'), { rate: 1.3, pitch: 1.1 }); break;
    case 'brak': audio.crack(); audio.pagar(1); audio.slam(0.8 * near(a, c)); arena.getar(a, b, c, 0.55, 1.7); fx.emit('dust', a, 0.2, c, 14); ui.dmg(a, b + 0.3, c, tr('BRAK!'), 1); G.shake = Math.max(G.shake, 0.22 * near(a, c)); audio.react('ooh', 0.9); arena.hype += 0.3; break;
    case 'cucian': cucian(v); break;
    case 'ompreng': if (F[b] && v) { const p = F[b], y = 1.25; fx.terbang(props.make('ompreng'), () => [p.x + Math.sin(p.yaw) * 0.5, y, p.z + Math.cos(p.yaw) * 0.5], () => (v.visible ? [v.x + Math.sin(v.yaw) * 0.35, y - 0.1, v.z + Math.cos(v.yaw) * 0.35] : null), 0.32); aman(330, () => { audio.wep('besi'); ui.dmg(v.x, 2.1, v.z, tr('MAKAN DULU!'), 1); }); aman(620, () => audio.slurp()); aman(1250, () => audio.slurp()); } break;
    case 'kenyang': if (v) { audio.sendawa(); ui.dmg(v.x, 2.15, v.z, tr('KEKENYANGAN!'), 1); } break;
    case 'panci': audio.whoosh(1); if (F[b]) { fx.ring(F[b].x, 0.06, F[b].z, 3.2); audio.say(tr('Awas, panci!'), { rate: 1.3, pitch: 1 }); } else audio.react('boo', 0.4); break;
    case 'pancijatuh': if (v) { fx.panci(props.make('pancibesar'), v); aman(290, () => { audio.wep('gong'); audio.slam(0.8 * near(v.x, v.z)); fx.ring(v.x, 1.5, v.z, 3.4); fx.emit('dust', v.x, 0.1, v.z, 18); fx.emit('spark', v.x, 1.7, v.z, 14); G.shake = Math.max(G.shake, 0.28 * near(v.x, v.z)); audio.react('ooh', 1); }); } break;
    case 'warga': if (v) { fx.hadang(props.make('warga'), v); fx.emit('dust', v.x + Math.sin(v.yaw) * 0.6, 0.1, v.z + Math.cos(v.yaw) * 0.6, 16); aman(220, () => { audio.slam(0.4 * near(v.x, v.z)); audio.grunt(110); ui.dmg(v.x, 2.25, v.z, tr('GOTONG ROYONG!'), 1); }); aman(900, () => audio.grunt(95)); if (a === me) getar(40); } break;
    case 'karpet': fx.karpet(b, c, d, g); audio.whoosh(1); audio.nz({ f: 420, f2: 180, g: 0.4, d: 0.5, a: 0.05 }); for (const k of [-1, 1]) fx.emit('conf', b + Math.cos(d) * k + Math.sin(d) * g * 0.5, 1.6, c - Math.sin(d) * k + Math.cos(d) * g * 0.5, 22); break;
    case 'kawal': if (v) { const o = F[b] ?? null; fx.kawal(props.make('pengawal'), v, o, c); fx.emit('dust', v.x, 0.1, v.z, 6); audio.whoosh(0.5); if (o) aman(600, () => { const k = near(o.x, o.z); audio.slam(0.9 * k); audio.grunt(85); fx.emit('dust', o.x, 0.1, o.z, 18); fx.ring(o.x, 0.06, o.z, 3); G.shake = Math.max(G.shake, 0.26 * k); ui.dmg(o.x, 2.2, o.z, tr('DIAMANKAN!'), 1); if (b === me) getar(40); }); } break;
    case 'rapat': if (v) { fx.rapat(props.make('kursirapat'), v); fx.emit('dust', v.x, 0.1, v.z, 10); audio.wep('besi'); aman(160, () => ui.dmg(v.x, 1.95, v.z, tr('DICATAT, PAK!'), 1)); if (a === me) getar(40); } break;
    case 'berkas': { const besar = d === 1, k = near(b, c); fx.berkas((n) => props.make(n), b, c, besar); audio.whoosh(besar ? 1 : 0.5); if (besar) audio.react('ooh', 0.8); aman(500, () => { audio.kertas(k); audio.slam((besar ? 1.2 : 0.4) * k); fx.emit('dust', b, 0.1, c, besar ? 30 : 8); if (besar) { audio.wep('besi'); fx.ring(b, 0.06, c, 4.5); G.shake = Math.max(G.shake, 0.45 * k); ui.dmg(b, 2.3, c, tr('ARSIPKAN!'), 1); getar(40); } }); break; }
    case 'stempel': audio.whoosh(1); fx.stempel(() => props.make('stempel'), F[b] ?? null, c, d); if (F[b]) audio.say(tr('Saya sahkan!'), { rate: 1.2, pitch: 0.8 }); else audio.react('boo', 0.4); break;
    case 'sah': fx.sah(b, c); aman(100, () => { audio.slam(1.25 * near(b, c)); audio.crack(); fx.ring(b, 0.06, c, 5.5); fx.emit('dust', b, 0.1, c, 46); G.shake = Math.max(G.shake, 0.5 * near(b, c)); ui.dmg(b, 2.3, c, tr('SAH!'), 1); audio.react('ooh', 1); getar(40); }); break;
    case 'getok': if (v) { audio.wep('gong'); aman(130, () => audio.wep('gong')); fx.emit('spark', v.x, 1.75, v.z, 26); ui.dmg(v.x, 2.2, v.z, tr('TENG!'), 1); G.shake = Math.max(G.shake, 0.3 * near(v.x, v.z)); audio.react('cheer', 0.8); } break;
    case 'mie': audio.slurp(); if (v) ui.dmg(v.x, v.y + 2, v.z, tr('NYAM!'), 1); break;
    case 'cangkul': audio.slam(1.1); audio.crack(); fx.ring(a, b, c, 4.5); fx.emit('dust', a, b + 0.1, c, 30); fx.emit('brown', a, b + 0.1, c, 26); G.shake = Math.max(G.shake, 0.38); break;
    case 'lumpur': fx.emit('brown', a, b + 0.15, c, 12); fx.emit('dust', a, b + 0.1, c, 5); audio.slam(0.3 * near(a, c)); break;
    case 'splat': audio.splat(); fx.emit('brown', a, b, c, 24); break;
    case 'slip': audio.whoosh(1); audio.react('ooh', 0.6); break;
  }
}
// listrik desa padam dan menyala lagi (Adventure level 3)
function listrik(mati) { arena.padam(mati); audio.listrik(!mati); if (mati) { ui.big(tr('LISTRIK PADAM!'), 1.5, 'kecil'); audio.react('ooh', 0.8); audio.say(tr('Waduh, listrik padam!'), { rate: 1.2 }); } else audio.react('cheer', 0.5); }
const lori = (v) => { audio.truk(1.7); audio.telolet(0.15); audio.say(tr('Awas, lori lewat!'), { rate: 1.3, pitch: 0.95 }); G.shake = Math.max(G.shake, 0.2); if (v) ui.dmg(v.x, 3.1, v.z, tr('TELOLET!'), 1); };
const uang = (v) => { audio.coin(); if (v) for (let q = 0; q < 3; q++) aman(q * 90, () => fx.emit('money', v.x + Math.sin(v.yaw) * (0.8 + q), 1.7, v.z + Math.cos(v.yaw) * (0.8 + q), 26)); };
const minyak = (v) => { audio.sizzle(); if (v) for (let q = 1; q < 4; q++) fx.emit('oil', v.x + Math.sin(v.yaw) * q * 0.7, 1.2 - q * 0.2, v.z + Math.cos(v.yaw) * q * 0.7, 22); };
const cucian = (v) => { audio.whoosh(1); audio.nz({ f: 260, f2: 120, g: 0.4, d: 0.4 }); if (v) for (let q = 1; q < 4; q++) { const x = v.x + Math.sin(v.yaw) * q * 0.8, z = v.z + Math.cos(v.yaw) * q * 0.8; fx.emit('kain', x, 1.3, z, 16); fx.emit('green', x, 1.2, z, 10); } };
function gayaSuara(id, v) { if (id === 'presiden') audio.fanfar(); if (id === 'menteri') audio.bel(0.1); if (id === 'kades') audio.kentongan(4, 0.18, 0.3); if (id === 'dokter') aman(700, () => audio.laugh()); if (id === 'gojek') audio.motor(1.7, 0); if (id === 'sultan') audio.motor(1.7, 1); if (id === 'bakso') for (let q = 0; q < 4; q++) aman(q * 260, () => audio.ting()); if (id === 'pegawai') audio.say(tr('Telat! Telat!'), { rate: 1.5, pitch: 1.2 }); if (id === 'preman') aman(500, () => audio.grunt(70)); if (id === 'nasgor') for (const q of [420, 840]) aman(q, () => { audio.wep('besi'); audio.sizzle(); fx.emit('fire', v.x + Math.sin(v.yaw) * 0.7, 1.1, v.z + Math.cos(v.yaw) * 0.7, 18); }); }
function gayaEfek(id, x, z, v) {
  switch (id) {
    case 'polisi': audio.whistle(); fx.ring(x, 1.2, z, 9); ui.dmg(x, 2.1, z, tr('PRIIIT!'), 1); break;
    case 'tentara': audio.slam(0.7); fx.emit('dust', x, 0.1, z, 16); break;
    case 'dokter': fx.emit('green', x, 0.6, z, 50); audio.nz({ f: 2600, f2: 900, g: 0.4, d: 0.3 }); fx.ring(x, 0.2, z, 7); break;
    case 'koruptor': uang(v); break;
    case 'bakso': fx.ring(x, 0.2, z, 6); fx.emit('dust', x, 0.3, z, 20); break;
    case 'nasgor': audio.fire(1.2); for (let q = 0; q < 8; q++) { const a = (q / 8) * 6.28; fx.emit('fire', v.x + Math.sin(a) * 1.3, 0.8, v.z + Math.cos(a) * 1.3, 20); } fx.ring(v.x, 0.5, v.z, 6); G.shake = 0.25; break;
    case 'ketoprak': case 'petani': audio.slam(1.2); audio.crack(); fx.ring(x, 0.05, z, 6.5); fx.emit('brown', x, 0.2, z, 40); fx.emit('dust', x, 0.1, z, 40); G.shake = 0.4; break;
    case 'gorengan': minyak(v); break;
    case 'preman': audio.grunt(65); audio.slap(); fx.ring(x, 1.3, z, 7); ui.dmg(x, 2.1, z, tr('MANA SETORAN?!'), 1); break;
    case 'parkir': audio.whistle(); aman(380, () => audio.whistle()); fx.ring(x, 1.3, z, 11); audio.say(tr('Terus, terus, mundur!'), { rate: 1.3, pitch: 1.1 }); break;
    case 'kost': cucian(v); break;
    case 'koki': audio.whoosh(1); audio.wep('besi'); fx.ring(x, 1.1, z, 10); ui.dmg(x, 2.1, z, tr('AYO MAKAN!'), 1); audio.say(tr('Ayo makan dulu, habiskan!'), { rate: 1.25, pitch: 1.05 }); break;
    case 'menteri': fx.ring(x, 1.5, z, 11); ui.dmg(x, 2.25, z, tr('RAPAT DADAKAN!'), 1); audio.say(tr('Rapat dadakan! Semua duduk!'), { rate: 1.25, pitch: 1 }); break;
    case 'presiden': fx.ring(x, 0.2, z, 7); fx.emit('dust', x, 0.1, z, 14); ui.dmg(x, 2.2, z, tr('BERI JALAN!'), 1); audio.say(tr('Permisi, beri jalan!'), { rate: 1.25, pitch: 0.8 }); break;
    case 'kades': fx.ring(x, 1.2, z, 11); ui.dmg(x, 2.15, z, tr('AYO, WARGA!'), 1); audio.say(tr('Ayo warga, gotong royong!'), { rate: 1.25, pitch: 0.85 }); break;
    case 'lori': lori(v); fx.emit('dust', x, 0.1, z, 30); break;
    case 'gojek': case 'sultan': fx.emit('dust', x, 0.1, z, 30); break;
  }
}
function gol(team, f, as, tag, s0, s1, bx, bz) {
  const aku = timku() === team, own = f < 0; audio.gol(); audio.peluit(2); arena.hype = 1.7; G.shake = Math.max(G.shake, 0.35); arena.getar(bx + Math.sign(bx) * 0.9, 0.9, bz, 0.5, 1.2); audio.pagar(0.8);
  ui.big(tr('GOOOL!'), 2.6, aku ? '' : 'merah'); ui.big(own ? tr('gol bunuh diri') : `${nama(f)}${tag ? ` · ${tr(tag)}` : ''}${as >= 0 ? ` (${tr('umpan {0}', nama(as))})` : ''}`, 3, 'kecil'); arena.tron(`${s0} - ${s1}`, own ? tr('BUNUH DIRI!') : tr('GOL {0}!', nama(f).toUpperCase()), team ? '#1d4fbf' : '#e2312d'); audio.say(own ? tr('Aduh, gol bunuh diri!') : `${tr('Gooool! {0}!', nama(f))}${tag ? ' ' + tr(tag).toLowerCase() + '!' : ''}`, { now: true, rate: 1.1 });
  for (let q = 0; q < 4; q++) aman(q * 350, () => { for (const k of [-1, 1]) fx.emit('conf', bx - Math.sign(bx) * 1.5, 3.6, k * 3, 34); }); if (!own) aman(650, () => focus(f, 3.6)); getar(aku ? [40, 30, 40, 30, 90] : 60);
}
const focus = (i, t) => { if (G.f[i]) { G.focus = i; G.focusT = t; } };

// ---------- kamera siaran dari pinggir lapangan
const ty = new Vector3(), te = new Vector3();
function camera(dt) {
  const asp = engine.getAspectRatio(cam), s = G.snap, tegak = asp < 1.1; let k = 4, fov = 0.8, fx0 = 0, fz0 = 0;
  if (!G.match) { if (asp < 1) { te.set(0, 0.9, -2.85); ty.set(0, 0.18, 0); } else { const o = clamp((asp - 1) * 0.62, 0.15, 0.72); te.set(-o * 0.9 + Math.sin(G.time * 0.25) * 0.14, 1.15, -2.8); ty.set(-o, 0.8, 0); } fov = asp < 1 ? 1.2 : 0.98; k = 5; }
  else if (!s || !G.f.length) { te.set(0, 2.4, -8); ty.set(0, 1.4, 4); }
  else if (s.ph === 'masuk') { const d = T_MASUK / 2, tim = s.pt < d ? 0 : 1, u = clamp((s.pt % d) / d, 0, 1), x = (tim ? 1 : -1) * lerp(1.0, 4.7, u); te.set(x - (tim ? 0.9 : -0.9), 1.2 + u * 0.25, -2.5); ty.set(x, 1.12, 0.4); fov = tegak ? 1.1 : 0.8; G.kam += dt; k = G.kam < 0.08 ? 99 : 7; }
  else {
    const me = G.f[G.match.me], fight = s.ph === 'fight'; G.focusT -= dt; const foc = G.focusT > 0 && G.focus !== null ? G.f[G.focus] : null;
    if (foc && ['gol', 'end', 'ricuh', 'langgar'].includes(s.ph)) { const u = s.ph === 'end' ? Math.sin(G.time * 0.35) * 0.9 : 0.5 * Math.sign(-foc.x || 1), d = 5; te.set(clamp(foc.x + u * 2.2, -HL + 0.6, HL - 0.6), s.ph === 'ricuh' ? 1.75 : 2.5, foc.z - d); ty.set(foc.x, 1.05, foc.z); fov = tegak ? 1.15 : 0.8; k = 4.5; fx0 = foc.x; fz0 = foc.z; }
    else if (fight) {
      let x = 0, z = 0, w = 0, sp = 0, zmin = 99; for (const f of G.f) { const d = Math.hypot(f.x - me.x, f.z - me.z), q = f === me ? 2.8 : clamp(1 - d / 6, 0.05, 1); x += f.x * q; z += f.z * q; w += q; } x /= w; z /= w; for (const f of G.f) { const d = Math.hypot(f.x - me.x, f.z - me.z); if (d < 4.5) { sp = Math.max(sp, Math.hypot(((f.x - x) / Math.max(asp, 1)) * 1.5, (f.z - z) * 0.8)); zmin = Math.min(zmin, f.z); } }
      const d = clamp(4.6 + sp * 1.4, 5.4, 9.5) * (tegak ? 1.35 : 1); te.set(x * 0.9, 1.5 + d * 0.36, Math.min(z - d * 0.94, zmin - 2.6)); ty.set(x, 0.95, z + 0.2); fov = 0.82; k = 3.6; fx0 = x; fz0 = z;
    } else {
      const b = bola.p, own = s.b[3] === me.idx, luar = me.st === 'keluar'; let x = lerp(b[0], me.x, luar ? 0 : own ? 0.5 : 0.28), z = lerp(b[2], me.z, luar ? 0 : 0.3); x += clamp(s.b[4], -8, 8) * 0.12; if (foc) { x = lerp(x, foc.x, 0.6); z = lerp(z, foc.z, 0.6); }
      const jauh = luar ? 0 : clamp(Math.abs(b[0] - me.x) - 7, 0, 8) * 0.35, d = (foc ? 8.6 : 11.2 + jauh) * (tegak ? 1.55 : asp < 1.5 ? 1.15 : 1); x = clamp(x, -HL + 2.4, HL - 2.4); te.set(x * 0.94, 0.8 + d * 0.49, z * 0.45 - d * 0.97); ty.set(x, 0.7, z * 0.6 + 0.5); fov = 0.78; k = foc ? 4.5 : 3.2; fx0 = x; fz0 = z * 0.6;
    }
  }
  cam.fov += (fov - cam.fov) * Math.min(1, dt * 6); arena.fokus(fx0, fz0);
  const q = 1 - Math.exp(-k * dt); Vector3.LerpToRef(G.eye, te, q, G.eye); Vector3.LerpToRef(G.look, ty, q, G.look); G.shake *= Math.exp(-7 * dt); const r = G.shake, n = G.time * 38; cam.position.set(G.eye.x + Math.sin(n) * r * 0.5, G.eye.y + Math.sin(n * 1.31 + 1) * r * 0.6, G.eye.z); cam.setTarget(ty.set(G.look.x + Math.sin(n * 0.87 + 2) * r * 0.25, G.look.y + Math.cos(n * 1.13) * r * 0.25, G.look.z));
}

// ---------- loop
const lihat = { x: 0, z: 0 };
const W = {
  fight: () => G.snap?.ph === 'fight', siap: (f) => ['main', 'siap'].includes(G.snap?.ph) && Math.hypot(f.x - bola.p[0], f.z - bola.p[2]) < 7,
  near: (f) => { const ph = G.snap?.ph; if (ph !== 'fight') { if ((ph !== 'main' && ph !== 'siap') || G.snap.b[3] === f.idx || Math.hypot(f.x - bola.p[0], f.z - bola.p[2]) > 8) return null; lihat.x = bola.p[0]; lihat.z = bola.p[2]; return lihat; } let b = null, bd = 3.1; for (const o of G.f) if (o !== f && o.row && o.st !== 'down' && o.info.team !== f.info.team) { const d = Math.hypot(o.x - f.x, o.z - f.z); if (d < bd) { bd = d; b = o; } } return b; },
  byIndex: (i) => G.f[i], item: (id) => G.items.get(id), itemType: (id) => G.items.get(id)?.type,
};
let sent = '', sentAt = 0, slowN = 0; const vp = new Viewport(0, 0, 1, 1);
let lebar = canvas.clientWidth; new ResizeObserver(() => { lebar = canvas.clientWidth; }).observe(canvas); // dibaca sekali: clientWidth di tiap label memaksa browser menghitung ulang tata letak
ui.project = (x, y, z) => { const w = engine.getRenderWidth(), h = engine.getRenderHeight(), s = lebar / w, p = Vector3.Project(ty.set(x, y, z), Matrix.IdentityReadOnly, scene.getTransformMatrix(), vp.toGlobal(w, h)); return [p.x * s, p.y * s, p.z]; };
const flame = (f) => { const p = f.wajan(); if (p) fx.apiWajan(p, f); };
function efekPemain(f) {
  const r = f.row; if (!r || !f.visible) return; const st = f.st, mv = f.mv, t = f.ct; if (r[18] & 1) fx.emit('fire', f.x, 0.9 + Math.random() * 0.6, f.z, 1); if (r[18] & 2 && Math.random() < 0.15) fx.emit('green', f.x, 1.7, f.z, 2);
  if (r[18] & 32 && Math.random() < 0.5) { const a = Math.random() * 6.28; fx.emit('fire', f.x + Math.sin(a) * 0.45, 0.15, f.z + Math.cos(a) * 0.45, 1); }
  if ((st === 'spc' && mv === 'nasgor' && t > 0.2 && t < 1.5) || (st === 'spesial' && mv === 'nasgor' && t > 0.3 && t < 1.8) || (['show', 'win'].includes(st) && f.id === 'nasgor')) flame(f);
  if ((st === 'spc' || st === 'spesial') && ['gojek', 'sultan', 'lori'].includes(mv) && t > 0.5 && t < 2) fx.emit('dust', f.x, 0.1, f.z, mv === 'gojek' ? 1 : 2);
  if (st === 'spesial' && mv === 'gorengan' && t > 0.35 && t < 1.6) fx.emit('oil', f.x, 0.1, f.z, 2); if (st === 'spesial' && mv === 'petani' && t > 0.85 && t < 1.7) fx.emit('brown', f.x + Math.sin(f.yaw), 0.1, f.z + Math.cos(f.yaw), 3);
  if ((st === 'sleding' && t < 0.55) || (st === 'spesial' && ['pegawai', 'tentara'].includes(mv) && t > 0.3 && t < 1.7)) fx.emit('dust', f.x, 0.06, f.z, 1);
}
function barang(dt) {
  for (const m of G.items.values()) { const r = m.row; m.mode(r[6] >= 0); if (r[6] < 0) { const k = 1 - Math.exp(-20 * dt); m.x += (r[2] - m.x) * k; m.y += (r[3] - m.y) * k; m.z += (r[4] - m.z) * k; m.mesh.position.set(m.x, m.y, m.z); m.sp = r[7] ? (m.sp || 0) + dt * 7 : (m.sp || 0) * Math.exp(-14 * dt); const a = r[5] / 2, c = Math.cos(m.sp / 2), s = Math.sin(m.sp / 2); m.mesh.rotationQuaternion.set(Math.cos(a) * s, Math.sin(a) * c, -Math.sin(a) * s, Math.cos(a) * c); } else { m.x = m.mesh.position.x; m.y = m.mesh.position.y; m.z = m.mesh.position.z; } }
}
engine.runRenderLoop(() => {
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.05), now = performance.now(); G.time += dt;
  if (G.match && G.snap && G.snap.ph !== 'masuk') { const i = input.read(), key = `${i.x},${i.z},${i.r},${i.b},${i.h}`; if (i.p.length || key !== sent || now - sentAt > 60) { if (now - sentAt > 15 || i.p.length) { net.input(i); sent = key; sentAt = now; } } }
  if (G.prev) { const f = G.prev; f.pt += dt; if (f.st === 'show' && f.pt > 4.2) showRow(f, 'free'); else if (f.st === 'free' && f.pt > 4 && !f.rahasia) showRow(f, 'show'); f.update(dt, { near: () => null }); if (f.st === 'show' && f.id === 'nasgor') flame(f); }
  for (const f of G.f) { f.update(dt, W); efekPemain(f); const v = f.visible && !!f.row && f.st !== 'keluar' && G.ph !== '' && !G.ph.startsWith('masuk'), own = G.snap?.b[3] === f.idx; for (const r of f.ring) { r.setEnabled(v); r.position.set(f.x, 0.025, f.z); const k = own ? 1.06 + 0.05 * Math.sin(G.time * 9) : 1; r.scaling.x = r.scaling.z = k; } }
  G.gelap = arena.sisa; if (G.match && G.snap) bola.update(dt, G, (now - G.snapAt) / 1000, fx); barang(dt);
  G.rus += ((G.snap?.ph === 'fight' ? 1 : 0) - G.rus) * Math.min(1, dt * 3); if (G.rus > 0.01) { const p = 0.5 + 0.5 * Math.sin(G.time * 7); arena.led.emissiveColor.set(1, p * 0.1, 0.02); arena.rim.diffuse.set(1, lerp(0.8, 0.2, G.rus), lerp(0.8, 0.12, G.rus)); G.rimOn = true; } else if (G.rimOn) { G.rimOn = false; arena.suasana(); }
  camera(dt); arena.update(dt); fx.update(dt); if (G.ph === 'fight') audio.sorak(0.6); audio.crowd(arena.hype); scene.render(); ui.frame(G, dt);
  // turunkan resolusi otomatis bila perangkat kewalahan: patah ringan (di bawah ~45 fps) sampai 1.45, berat (di bawah ~33 fps) sampai 1.8
  if (document.visibilityState === 'visible' && G.time > 4) { const d = engine.getDeltaTime(), maks = d > 30 ? 1.8 : 1.45; slowN = d > 22 ? slowN + 1 : Math.max(0, slowN - 0.4); if (slowN > 45 && d > 22 && scale < maks) { scale = Math.min(maks, scale * 1.2); engine.setHardwareScalingLevel(scale); slowN = 0; arena.shadow.getShadowMap().refreshRate = 2; } }
});
addEventListener('resize', () => engine.resize());
engine.onContextRestoredObservable.add(() => location.reload()); // kartu grafis sempat mati: muat ulang supaya semua tekstur kembali
ui.home(); net = new Net({ url: SERVER.replace(/^http/, 'ws') + '/ws', token, app: !!APP, tamat: () => ui.tamat(), nama: () => localStorage.ksName, ip: APP?.alamat, pesan: (m) => PESAN[m.t]?.(m), status: (v) => { ui.online(v); if (!v) G.me = null; }, toast: (t) => ui.toast(t) }); await preview(ui.sel).catch((e) => { console.error(e); ui.toast(tr('Model karakter gagal dimuat. Muat ulang halaman.')); }); await $('#muat img').decode().catch(() => {}); setTimeout(() => { $('#muat').classList.add('off'); setTimeout(() => $('#muat').remove(), 600); }, Math.max(0, 1800 - performance.now())); // gambar pembuka tampil paling sedikit 1,8 detik
for (const c of CHARS) if (ui.boleh(c.id)) loadGeom(c.id).catch(() => {}); // muat sisanya di latar
if (location.hash === '#uji') window.KS = { net, G, engine, scene, cam, ui, send, arena, fx, audio, bola, Fighter, loadGeom, props, baris, rompi };
