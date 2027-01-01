// Ikon medali Lawan Bot: 0 = perunggu (Santai), 1 = perak (Normal), 2 = emas (Ganas). Medalinya diberikan dan disimpan server.
import { tr } from './bahasa.js';

const WARNA = [['#c9783c', '#7d4216'], ['#dfe4ec', '#7c8798'], ['#ffd23c', '#b07a00']];
export const NAMA_MEDALI = ['Medali perunggu', 'Medali perak', 'Medali emas'];
const ikon = (l) => `<svg viewBox="0 0 20 28" role="img" aria-label="${tr(NAMA_MEDALI[l])}"><path d="M3 0h5l4 11H7z" fill="#e2312d"/><path d="M17 0h-5L8 11h5z" fill="#1d5fd0"/><circle cx="10" cy="18.500" r="8.300" fill="${WARNA[l][0]}" stroke="${WARNA[l][1]}" stroke-width="2"/><path d="M10 13.200l1.600 3.400 3.700.4-2.800 2.500.8 3.700-3.300-1.900-3.300 1.900.8-3.700L4.700 17l3.700-.4z" fill="${WARNA[l][1]}"/></svg>`;
export const medali = (d) => { const l = Array.isArray(d) ? [0, 1, 2].filter((x) => d.includes(x)) : []; return l.length ? `<span class="mdl">${l.map(ikon).join('')}</span>` : ''; };
