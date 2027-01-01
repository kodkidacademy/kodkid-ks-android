// Membangun aplikasi Android. Jalankan: npm run app -- https://alamat-server   (atau isi APP_SERVER di .env)
//   tanpa alamat  : memakai https://ks.kodkid.net
//   tanpa pilihan : kunuha-uji.apk, bisa langsung dipasang di HP untuk dicoba
//   --rilis       : kunuha-rilis.aab untuk Play Store (butuh kunci, lihat README)
// Server http:// (misalnya http://192.168.1.8:3002) hanya untuk uji coba di jaringan sendiri.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bundel, terpakai } from './build.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), di = (...p) => path.join(ROOT, ...p); if (fs.existsSync(di('.env'))) process.loadEnvFile(di('.env'));
const arg = process.argv.slice(2), rilis = arg.includes('--rilis'), server = (arg.find((a) => !a.startsWith('--')) || process.env.APP_SERVER || 'https://ks.kodkid.net').replace(/\/+$/, ''), stop = (t) => { console.error(t); process.exit(1); };
if (!/^https?:\/\/[^/\s]+/.test(server)) stop('Alamat server belum ada. Contoh: npm run app -- https://ks.domainmu.com'); const http = server.startsWith('http://'); if (rilis && http) stop('Aplikasi rilis harus memakai server https://');

// 1. isi aplikasi = public/ + game.js yang tahu alamat server
fs.mkdirSync(di('dist-app'), { recursive: true }); for (const f of fs.readdirSync(di('dist-app'))) fs.rmSync(di('dist-app', f), { recursive: true, force: true }); // foldernya dibiarkan: bisa sedang dibuka program lain
fs.cpSync(di('public'), di('dist-app'), { recursive: true, filter: (f) => path.basename(f) !== 'game.js' && path.basename(f) !== 'manifest.webmanifest' && terpakai(f) }); await bundel(di('dist-app/game.js'), server);
fs.writeFileSync(di('dist-app/index.html'), fs.readFileSync(di('dist-app/index.html'), 'utf8').replace(/<link rel="manifest"[^>]*>\s*/, ''));

// 2. salin ke proyek Android
const env = { ...process.env, CAPACITOR_TELEMETRY_DISABLED: '1' }, sdk = env.ANDROID_HOME || (process.platform === 'win32' ? path.join(os.homedir(), 'AppData/Local/Android/Sdk') : path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk'));
if (!fs.existsSync(sdk)) stop('Android SDK tidak ditemukan. Pasang Android Studio, atau isi ANDROID_HOME.'); env.ANDROID_HOME = sdk;
const jbr = ['C:/Program Files/Android/Android Studio/jbr', '/Applications/Android Studio.app/Contents/jbr/Contents/Home', '/opt/android-studio/jbr'].find((p) => fs.existsSync(p)); if (!env.JAVA_HOME && jbr) env.JAVA_HOME = jbr;
execSync('npx cap sync android', { cwd: ROOT, env, stdio: 'inherit' });
if (http) { const f = di('android/app/src/main/assets/capacitor.config.json'), c = JSON.parse(fs.readFileSync(f, 'utf8')); c.server = { ...c.server, androidScheme: 'http' }; fs.writeFileSync(f, JSON.stringify(c, null, 2)); } // halaman https tidak boleh membuka ws://

// 3. bangun
execSync(`${process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'} ${rilis ? 'bundleRelease' : 'assembleDebug'} -Pcleartext=${http} --console=plain -q`, { cwd: di('android'), env, stdio: 'inherit' });
const hasil = rilis ? 'kunuha-rilis.aab' : 'kunuha-uji.apk'; fs.copyFileSync(di('android/app/build/outputs', rilis ? 'bundle/release/app-release.aab' : 'apk/debug/app-debug.apk'), di(hasil)); console.log(`\nJadi: ${di(hasil)} (${(fs.statSync(di(hasil)).size / 1048576).toFixed(1)} MB), server: ${server}`);
