/* CHAT KANTOR AGEN ala Teams: chat Master, chat per sesi (Lead), riwayat, "perlu jawabanmu", saran balasan, mode kilat, lampiran gambar.
   Data sesi dari /api/sesi (sistem.py); chat lewat /api/master/* (chat_master.py). Token POST diisi server.py saat /master.js dilayani. */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function hashTeks(s){ let h = 2166136261; for (let i=0;i<s.length;i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
const inisial = t => { const w = String(t || '?').replace(/^\[[^\]]*\]\s*/, '').match(/[A-Za-z0-9]+/g) || ['?'];
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase(); };
// Fork = anggota tim: Lead ber-induk yang LEAD INDUKNYA MASIH AKTIF. Induk sudah tutup = dianggap Lead sendiri (sama dgn ruang tim kantor3d.js).
// Aturan LEWAT LEAD: fork tidak di-chat langsung; jalurnya anggota -> Lead -> Master.
const sidAgen = a => String(a && a.id || '').replace(/^sesi-/, '');
const leadInduk = a => a && a.induk ? (DATA.agen || []).find(x => x.peran === 'Lead' && x.status !== 'selesai' && sidAgen(x) === a.induk) || null : null;
const peranTampil = a => a && a.peran === 'Lead' && !a.master && leadInduk(a) ? 'Fork' : (a ? a.peran : 'Lain');
// data sesi: AGEN (Map id -> {data}) diisi dari /api/sesi tiap 3 dtk
const DATA = {agen: []}, AGEN = new Map();
function semuaAgen(){ return DATA.agen; }
async function muatAgenV2(){ try { const d = await (await fetch('/api/sesi', {cache:'no-store'})).json(); DATA.agen = d.agen || [];
  AGEN.clear(); for (const a of DATA.agen) AGEN.set(a.id, {data: a}); } catch (e) {} }
muatAgenV2(); setInterval(muatAgenV2, 3000);
function cariLead(nama){
  nama = String(nama || '').trim().toLowerCase(); if (!nama) return null;
  return [...AGEN.values()].find(x => x.data && x.data.peran === 'Lead' && x.data.status !== 'selesai'
    && [x.data.judul_sesi, x.data.deskripsi].some(n => (n || '').trim().toLowerCase() === nama)) || null;
}
// AVATAR GAMBAR PER SESI (avatar.json, opsional). Terikat ID sesi, bukan nama, supaya tetap benar walau nama sesi berubah. Tanpa gambar = inisial nama.
//   {"sesi-<uuid>": "avatar/<berkas>.png", "@master": "avatar/ceo.png"}   ("@master" = Chat Master yang aktif)
let AVATAR = {};
async function muatAvatar(){ try { const r = await fetch('/avatar.json', {cache:'no-store'}); if (r.ok) AVATAR = await r.json(); } catch (e) {} }
muatAvatar(); setInterval(muatAvatar, 30000);
function avatarAgen(a){ if (!a) return null; return AVATAR[a.id] || (a.master === 'aktif' && AVATAR['@master']) || null; }
function avatarUrl(nama){ nama = String(nama || '').trim(); if (!nama) return null;   // nama -> sesi aktif dengan nama PERSIS itu -> ID
  const ag = (DATA.agen || []).filter(a => a.peran === 'Lead' && a.status !== 'selesai' && (a.deskripsi === nama || a.judul_sesi === nama));
  return ag.length === 1 ? avatarAgen(ag[0]) : null; }
const avatarMaster = () => AVATAR['@master'] || null;
// URUTAN DAFTAR CHAT = aktivitas terakhir di atas, ala Teams.
// Waktu sesi = paling baru dari: aktivitas terakhir transkripnya (data agen `akhir`) dan pesan lewat CEO yang menyangkut sesi itu
// (kamu->sesi `ke`, kirim `ke`, masuk `dari`, terusan "[dari X]"). CEO tetap disematkan di atas. Saat kursor di atas daftar (URUT.tahan),
// urutan lama dipertahankan supaya kartu tidak melompat saat diklik; sesi baru tetap muncul di atas.
function waktuChat(nama){ const n = String(nama || '').toLowerCase(); let w = 0;
  const a = (DATA.agen || []).find(x => x.peran === 'Lead' && x.status !== 'selesai' && (x.deskripsi === nama || x.judul_sesi === nama));
  if (a) w = Number(a.akhir) || 0;
  for (const e of (MCHAT.ev || [])){ const t = Number(e.w) || 0; if (t <= w) continue;
    if (String(e.ke || '').toLowerCase() === n || String(e.dari || '').toLowerCase() === n
      || (e.j === 'master' && String(e.teks || '').toLowerCase().startsWith('[dari ' + n + ']'))) w = t; }
  return w; }
const URUT = {tahan: false, susunan: []};
function urutChat(daf){
  let baru = daf.slice().sort((p, q) => waktuChat(q.nama) - waktuChat(p.nama) || p.nama.localeCompare(q.nama));
  if (URUT.tahan && URUT.susunan.length){ const i = n => URUT.susunan.indexOf(n);
    baru = baru.slice().sort((p, q) => { const a = i(p.nama), b = i(q.nama); return a < 0 && b < 0 ? 0 : a < 0 ? -1 : b < 0 ? 1 : a - b; }); }
  URUT.susunan = baru.map(x => x.nama); return baru; }
function jamDaftar(w){ if (!w) return ''; const d = new Date(w * 1000), k = new Date(), kem = new Date(k - 864e5);
  if (d.toDateString() === k.toDateString()) return d.toLocaleTimeString('id-ID', {hour: '2-digit', minute: '2-digit'});
  if (d.toDateString() === kem.toDateString()) return 'kemarin';
  return d.toLocaleDateString('id-ID', {day: 'numeric', month: 'short'}); }
const fotoMaster = () => avatarMaster() ? `<img class="fotoAva" src="${esc(avatarMaster())}" alt="">` : '';
const fotoAva = nama => { const u = avatarUrl(nama); return u ? `<img class="fotoAva" src="${esc(u)}" alt="">` : ''; };
const leadMaster = () => [...AGEN.values()].find(x => x.data && x.data.master === 'aktif') || null;
function laporKeCEO(){}            // diisi hidup.js (window.laporKeCEO): karakter berjalan ke meja CEO
function lempar(){}                // cadangan: animasi surat antar karakter (belum dipakai)

// ---- ikon (IK) ----
const IK = {
  kilat: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.2 1.2L3.2 9h4l-1 5.8L12.8 7H8.6z" fill="currentColor"/></svg>',
  bintang: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.6l1.9 4 4.4.5-3.3 3 .9 4.3L8 11.2l-3.9 2.2.9-4.3-3.3-3 4.4-.5z" fill="currentColor"/></svg>',
  tutup: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  menu: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.3" cy="8" r="1.5" fill="currentColor"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="12.7" cy="8" r="1.5" fill="currentColor"/></svg>',
  teruskan: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 12.5c.6-4 3.2-6 7.5-6h2.5M9.5 3.5l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  kirim: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8.2L14 2.5 10.6 14 8 9.3z" fill="currentColor" opacity=".9"/><path d="M8 9.3L14 2.5" stroke="#fff4d6" stroke-width="1" opacity=".7"/></svg>',
  bawah: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  kanan: '<svg class="ik" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
// ---- ikon UI + uriSvg ----
const GRS = 'stroke="#2f3f5f" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"';
const svgUI = (isi, vb = '0 0 24 24') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${isi}</svg>`;
const IKON_UI = {
  amplop: svgUI(`<rect x="2.5" y="5.5" width="19" height="13" rx="2.5" fill="#fff" ${GRS}/><path d="M3.5 7l8.5 6.2L20.5 7" fill="none" ${GRS}/><circle cx="18.5" cy="6.5" r="3" fill="#e0503e" stroke="#fff" stroke-width="1.2"/>`),
  gedung: svgUI(`<rect x="4" y="3.5" width="11" height="17" rx="1.2" fill="#dfe8f8" ${GRS}/><rect x="15" y="9" width="5.5" height="11.5" rx="1" fill="#f7ddd5" ${GRS}/><g fill="#3b7ddd"><rect x="6.3" y="6" width="2.2" height="2.2" rx=".4"/><rect x="10.3" y="6" width="2.2" height="2.2" rx=".4"/><rect x="6.3" y="10" width="2.2" height="2.2" rx=".4"/><rect x="10.3" y="10" width="2.2" height="2.2" rx=".4"/><rect x="6.3" y="14" width="2.2" height="2.2" rx=".4"/></g><rect x="10" y="15.5" width="3" height="5" fill="#c99a5e" ${GRS}/>`),
  balon: svgUI(`<path d="M4.5 4.5h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4.5 3.5V16.5h-2.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z" fill="#fff" ${GRS}/><path d="M7 9h10M7 12.2h6.5" ${GRS}/>`),
  layar: svgUI(`<rect x="2.5" y="4" width="19" height="12.5" rx="1.8" fill="#fff" ${GRS}/><path d="M9 20.5h6M12 16.5v4" ${GRS}/><path d="M10 7.8l4.5 2.5-4.5 2.5z" fill="#4fa66b" ${GRS}/>`),
  jam: svgUI(`<circle cx="12" cy="12" r="8.8" fill="#fff" ${GRS}/><path d="M12 7v5.2l3.4 2" fill="none" ${GRS}/><circle cx="12" cy="12" r="1" fill="#2f3f5f"/>`),
  kalender: svgUI(`<rect x="3.5" y="5" width="17" height="15.5" rx="2" fill="#fff" ${GRS}/><path d="M3.5 9.5h17" ${GRS}/><rect x="3.5" y="5" width="17" height="4.5" rx="2" fill="#e0503e" ${GRS}/><path d="M8 3.5v3M16 3.5v3" ${GRS}/><g fill="#2f3f5f"><circle cx="8" cy="13" r="1"/><circle cx="12" cy="13" r="1"/><circle cx="16" cy="13" r="1"/><circle cx="8" cy="16.6" r="1"/><circle cx="12" cy="16.6" r="1"/></g>`),
  speaker: svgUI(`<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="#fff" ${GRS}/><path d="M15.5 9a4 4 0 0 1 0 6M17.8 6.8a7.2 7.2 0 0 1 0 10.4" fill="none" ${GRS}/>`),
  monitor: svgUI(`<rect x="2.5" y="4" width="19" height="12.5" rx="1.8" fill="#fff" ${GRS}/><path d="M9 20.5h6M12 16.5v4" ${GRS}/><rect x="5" y="6.5" width="5" height="3" rx=".6" fill="#f7ddd5"/><rect x="11" y="6.5" width="8" height="3" rx=".6" fill="#dfe8f8"/><rect x="5" y="10.5" width="14" height="3.5" rx=".6" fill="#ffe68f"/>`),
  laptop: svgUI(`<rect x="5" y="5" width="14" height="9.5" rx="1.4" fill="#dfe8f8" ${GRS}/><path d="M2.8 18.5h18.4l-2-3.5H4.8z" fill="#fff" ${GRS}/><path d="M8 8.5h6M8 11h4" stroke="#3b7ddd" stroke-width="1.5" stroke-linecap="round"/>`),
  mapCentang: svgUI(`<path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 19 19.5H5a1.5 1.5 0 0 1-1.5-1.5z" fill="#ffe68f" ${GRS}/><path d="M8.5 13.2l2.4 2.4 4.8-4.8" fill="none" stroke="#4fa66b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`),
  tanya: svgUI(`<path d="M4.5 3.5h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-2 3.5-2-3.5h-5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" fill="#fff" ${GRS}/><path d="M9.6 7.8a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1 .8-1 1.5v.3" fill="none" stroke="#3b7ddd" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="14" r="1.1" fill="#3b7ddd"/>`),
  seru: svgUI(`<circle cx="12" cy="12" r="9" fill="#e0503e" ${GRS}/><path d="M12 7v6" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.4" fill="#fff"/>`),
  awan: svgUI(`<circle cx="15.5" cy="8" r="3.4" fill="#ffd34d" ${GRS}/><path d="M6.5 18.5h10a3.5 3.5 0 0 0 .3-7 4.6 4.6 0 0 0-8.8-.6A3.8 3.8 0 0 0 6.5 18.5z" fill="#fff" ${GRS}/><path d="M8.5 21l-.6 1.2M12.2 21l-.6 1.2M15.9 21l-.6 1.2" stroke="#3b7ddd" stroke-width="1.5" stroke-linecap="round"/>`),
  menara: svgUI(`<path d="M8 21V6.5l4-3 4 3V21z" fill="#dfe8f8" ${GRS}/><path d="M3.5 21v-8.5h4.5M16 21V10h4.5v11" fill="#bfe0f4" ${GRS}/><path d="M2.5 21h19" ${GRS}/><g stroke="#3b7ddd" stroke-width="1.3" stroke-linecap="round"><path d="M10.2 9v9.5M13.8 9v9.5"/></g>`),
  tas: svgUI(`<rect x="3" y="7.5" width="18" height="12" rx="2" fill="#c99a5e" ${GRS}/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2" fill="none" ${GRS}/><path d="M3 12.5h18" ${GRS}/><rect x="10.5" y="11" width="3" height="3" rx=".6" fill="#ffe68f" ${GRS}/>`),
};
const uriSvg = s => `url("data:image/svg+xml,${encodeURIComponent(s.includes('xmlns') ? s : s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}")`;
// ---- notifikasi ----
const NOTIF = {lama: new Map(), siap: false};
const WARNA_NOTIF = {seru: ['#e0503e', '#fde8e4'], laptop: ['#4fa66b', '#e6f4ea'], mapCentang: ['#e8b520', '#fff6cc'], tanya: ['#3b7ddd', '#e8f0fd'], amplop: ['#e0503e', '#fde8e4']};
function notif(ikon, judul, teks, penting = false){   // penting: tampil lebih lama + bergoyang (pertanyaan yang harus segera dijawab)
  let w = $('notifW'); if (!w){ w = document.createElement('div'); w.id = 'notifW'; document.body.appendChild(w); }
  const k = document.createElement('div'); k.className = 'notif' + (penting ? ' penting' : ''); const [c1, c2] = WARNA_NOTIF[ikon] || WARNA_NOTIF.tanya; k.style.setProperty('--warna', c1); k.style.setProperty('--latar', c2);
  k.innerHTML = `<span class="nik">${IKON_UI[ikon] || ''}</span><span class="nisi"><b>${esc(judul)}</b><span>${esc(teks)}</span></span>`;
  w.appendChild(k); while (w.children.length > 3) w.firstChild.remove();
  const lama = penting ? 9000 : 4200; setTimeout(() => k.classList.add('pergi'), lama); setTimeout(() => k.remove(), lama + 500);
}
// ---- BANGUNIN (sesi tidur) ----
// ═ BANGUNIN: sesi Lead yang mati (bukan Chat Master) bisa dibuka lagi di Claude Desktop lewat server (POST /api/sesi/bangun);
// tombol di kartu daftar, panel detail, dan chip "tidur" di Chat Master. Status dipantau lewat GET /api/sesi/bangun. ═
var BANGUN = {st: {}, timer: null};   // var: dibaca gambarSesi yang bisa terpanggil sebelum blok ini
function bisaBangun(a){ if (!a || a.peran !== 'Lead' || a.status !== 'selesai' || a.master || !/^sesi-[0-9a-f-]{36}$/.test(a.id)) return false;
  // nama yang sama sedang hidup, atau ada transkrip lebih baru bernama sama -> tombol tidak ditampilkan (sama dengan aturan server)
  return !semuaAgen().some(x => x !== a && x.peran === 'Lead' && x.deskripsi === a.deskripsi && (x.status !== 'selesai' || (x.akhir || 0) > (a.akhir || 0))); }
function tombolBangun(a){ if (!bisaBangun(a)) return ''; const sid = a.id.slice(5), s = BANGUN.st[sid], proses = s && s.status === 'membangunkan';
  return `<button type="button" class="bangunin${proses ? ' proses' : ''}" data-bangun="${esc(sid)}" title="Buka lagi sesi ini di Claude Desktop supaya bisa dipanggil Master">${proses ? 'Membangunkan...' : 'Bangunin'}</button>`; }
async function bangunin(sid){
  const a = semuaAgen().find(x => x.id === 'sesi-' + sid), nama = a ? a.deskripsi : 'sesi';
  if (BANGUN.st[sid] && BANGUN.st[sid].status === 'membangunkan') return;
  if (!confirm(`Bangunin sesi "${nama}"?\n\nClaude Desktop akan membuka sesi itu (jendela Desktop pindah ke sesi tersebut). Belum ada pesan yang dikirim.`)) return;
  try { await postMaster('/api/sesi/bangun', {id: sid}); BANGUN.st[sid] = {status: 'membangunkan', nama}; segarBangun(); setTimeout(ambilBangun, 1500); }
  catch (e) { alert('Gagal membangunkan ' + nama + ': ' + e.message); }
}
async function ambilBangun(){
  try { const r = await fetch('/api/sesi/bangun', {cache: 'no-store'}); if (!r.ok) return; const j = await r.json(), lama = BANGUN.st; BANGUN.st = j.sesi || {};
    let berubah = false;
    for (const [sid, s] of Object.entries(BANGUN.st)) if (lama[sid] && lama[sid].status === 'membangunkan' && s.status !== 'membangunkan'){ berubah = true;
      if (typeof notif === 'function') notif(s.status === 'hidup' ? 'benih' : 'seru', s.nama, s.status === 'hidup' ? 'sudah bangun, siap dipanggil' : s.pesan); }
    if (berubah){ muatAgenV2(); ambilSesi(); }
    segarBangun();
    if (Object.values(BANGUN.st).some(s => s.status === 'membangunkan')) setTimeout(ambilBangun, 2000); } catch (e) {}
}
function segarBangun(){ gambarSesi(); }
ambilBangun();
// ---- CHAT MASTER + PERLU JAWABAN + seret/ubah ukuran panel ----
// ═════ CHAT MASTER ═════
// Panel "Chat Master" (jendela mengambang, tombol Master di bar bawah): chat ke proses koordinator (claude -p) di server. Event dari /api/master?sejak=<id>:
// kamu / master / kirim (ke = sesi tujuan) / masuk (dari = sesi pengirim) / alat / sistem / galat.
// POST wajib header X-Token (disisipkan server ke /master.js).
let TOKEN_MASTER = '__TOKEN_MASTER__';
// token berganti tiap server menyala: kalau POST ditolak "token salah", ambil token baru dari /master.js (same-origin) lalu ulang sekali
async function segarkanToken(){
  try { const m = (await (await fetch('/master.js', {cache:'no-store'})).text()).match(/let TOKEN_MASTER = '([A-Za-z0-9_-]{16,})'/);
    if (m){ TOKEN_MASTER = m[1]; return true; } } catch (e) {}
  return false;
}
async function postToken(jalur, opsi){
  const kirim = () => fetch(jalur, {...opsi, method:'POST', headers:{...opsi.headers, 'X-Token':TOKEN_MASTER}});
  let r = await kirim();
  if (r.status === 403){ const j = await r.clone().json().catch(() => ({})); if (/token/.test(j.error || '') && await segarkanToken()) r = await kirim(); }
  return r;
}
const MCHAT = {ev:[], akhir:0, status:'', galat:'', dimuat:false, belum:false, timer:null, buka:false};
const STATUS_M = {mati:'CEO tidur', siap:'CEO siap', sibuk:'CEO berpikir...'};
// markdown ringan untuk chat. Inline: `kode` (jalur file / perintah bisa diklik untuk disalin), **tebal**, *miring*, [teks](url).
// Blok (mdChat): paragraf, judul #, daftar - / 1. bertingkat (indentasi), ``` blok kode + tombol salin, tabel |a|b|, > kutipan, ---.
function mdInline(src){
  const simpan = [];
  let h = esc(src).replace(/`([^`\n]+)`/g, (_, k) => { const jalur = /[\\/]/.test(k) || /\.\w{1,5}$/.test(k);
    simpan.push(/^https?:\/\/[^\s"]+$/.test(k) ? `<a href="${k}" target="_blank" rel="noopener" title="Buka di tab baru"><code>${k}</code></a>` : jalur ? `<code class="mcopy" data-salin="${k}" title="Klik untuk menyalin">${k}</code>` : `<code>${k}</code>`); return `\u0000${simpan.length - 1}\u0000`; });
  h = h.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, t, u) => /^https?:\/\//.test(u) ? `<a href="${u}" target="_blank" rel="noopener" title="Buka di tab baru">${t}</a>`
    : `<span class="mcopy" data-salin="${u}" title="${u} (klik untuk menyalin)">${t}</span>`);
  h = h.replace(/(^|[\s(])(https?:\/\/[^\s<>"\u0000]+?)(?=[.,;:!?)]*(?:[\s<]|$))/g, (_, a, u) => `${a}<a href="${u}" target="_blank" rel="noopener" title="Buka di tab baru">${u}</a>`);   /* URL telanjang = link tab baru */
  h = h.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(>])\*([^*\s][^*\n]*?)\*(?=[\s).,:;!?<]|$)/g, '$1<i>$2</i>');
  return h.replace(/\u0000(\d+)\u0000/g, (_, i) => simpan[+i]);
}
const teksChat = s => mdInline(s);
const RE_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
function mdDaftar(items){
  let h = ''; const st = [];
  for (const it of items){
    const tag = it.ord ? 'ol' : 'ul', buka = () => { h += `<${tag}${it.ord && it.n > 1 ? ` start="${it.n}"` : ''}>`; st.push({ind: it.ind, tag}); };
    while (st.length > 1 && it.ind < st[st.length - 1].ind) h += `</li></${st.pop().tag}>`;
    const top = st[st.length - 1];
    if (!top || it.ind > top.ind) buka();
    else { h += '</li>'; if (top.tag !== tag){ h += `</${st.pop().tag}>`; buka(); } }
    h += `<li>${mdInline(it.t)}`;
  }
  while (st.length) h += `</li></${st.pop().tag}>`;
  return h;
}
function mdChat(src){
  const L = String(src ?? '').replace(/\r/g, '').split('\n'); let h = '', i = 0, para = [];
  const tutup = () => { if (para.length){ h += `<p>${para.map(mdInline).join('<br>')}</p>`; para = []; } };
  const sel = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(x => x.trim());
  while (i < L.length){
    const b = L[i];
    if (/^\s*```/.test(b)){ tutup(); const isi = []; i++; while (i < L.length && !/^\s*```/.test(L[i])) isi.push(L[i++]); i++;
      h += `<div class="mkode"><button type="button" class="msalin" title="Salin kode">salin</button><pre><code>${esc(isi.join('\n'))}</code></pre></div>`; continue; }
    if (!b.trim()){ tutup(); i++; continue; }
    const hd = b.match(/^\s{0,3}(#{1,4})\s+(.*)$/);
    if (hd){ tutup(); h += `<div class="mh mh${hd[1].length}">${mdInline(hd[2].replace(/\s*#+\s*$/, ''))}</div>`; i++; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(b)){ tutup(); h += '<hr>'; i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(b) && /^\s*\|?\s*:?-{2,}/.test(L[i + 1] || '')){ tutup(); const kep = sel(b), rows = []; i += 2;
      while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) rows.push(sel(L[i++]));
      h += `<div class="mtabel"><table><thead><tr>${kep.map(c => `<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${mdInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; continue; }
    if (/^\s*>/.test(b)){ tutup(); const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, ''));
      h += `<blockquote>${mdChat(q.join('\n'))}</blockquote>`; continue; }
    if (RE_ITEM.test(b)){ tutup(); const items = [];
      while (i < L.length){ const x = L[i], m = x.match(RE_ITEM);
        if (m){ items.push({ind: m[1].replace(/\t/g, '  ').length, ord: /\d/.test(m[2]), n: parseInt(m[2]) || 1, t: m[3]}); i++; continue; }
        if (x.trim() && /^\s{2,}\S/.test(x) && items.length){ items[items.length - 1].t += ' ' + x.trim(); i++; continue; }   // lanjutan baris butir
        if (!x.trim()){ const nx = L.slice(i + 1).find(y => y.trim()); if (nx && (RE_ITEM.test(nx) || /^\s{2,}\S/.test(nx))){ i++; continue; } }
        break; }
      h += mdDaftar(items); continue; }
    para.push(b); i++;
  }
  tutup(); return h;
}
// blok pertanyaan klarifikasi Master: baris "**Perlu kamu jawab:**" + daftar bernomor -> kotak sorotan
const RE_TANYA = /^\s*\*\*\s*Perlu kamu jawab\s*:?\s*\*\*\s*:?\s*$/im;
// pilihan jawaban satu poin (gratis, dari teks Master): >= 2 teks tebal ("**A (rapihin)**", "**ya**"),
// atau pola "(x / y)". Nilai: huruf opsi kalau diawali A-D ("A (rapihin)" -> "A"), selain itu teksnya.
function opsiPoin(x){
  let xs = [...x.matchAll(/\*\*([^*\n]{1,40})\*\*/g)].map(m => m[1].trim());
  if (xs.length < 2){ const m = x.match(/\(([^()]{1,80}\/[^()]{1,80})\)/); xs = m ? m[1].split('/').map(t => t.replace(/\*/g, '').trim()) : []; }
  xs = [...new Set(xs.filter(t => t && t.length <= 40))].slice(0, 5);
  return xs.length >= 2 ? xs.map(t => ({label: t, nilai: (t.match(/^([A-D])(?=$|[\s(.:)])/) || [])[1] || t})) : [];
}
// rekomendasi Master per poin: "Saran: **X**" (X = salah satu pilihan). Dicabut dari teks poin / sub-butir sebelum pilihan diurai.
const RE_SARAN = /\s*\(?\s*Saran\s*:\s*\*\*([^*\n]{1,60})\*\*\s*\)?\s*\.?/i;
function cabutSaran(P){
  let m = RE_SARAN.exec(P.t);
  if (m){ P.t = (P.t.slice(0, m.index) + ' ' + P.t.slice(m.index + m[0].length)).trim(); return m[1].trim(); }
  for (let i = 0; i < P.sub.length; i++){ m = RE_SARAN.exec(P.sub[i]);
    if (m){ const sisa = (P.sub[i].slice(0, m.index) + ' ' + P.sub[i].slice(m.index + m[0].length)).replace(/^\s*[-:,]\s*/, '').trim();
      if (sisa) P.sub[i] = sisa; else P.sub.splice(i, 1); return m[1].trim(); } }
  return '';
}
// pilihan mana yang disarankan: cocok nilai, label, atau huruf opsi (tanpa beda besar-kecil)
const norm = t => String(t).replace(/\*/g, '').trim().toLowerCase();
const cocokSaran = (o, x) => !!x && (norm(o.nilai) === norm(x) || norm(o.label) === norm(x) || (/^[A-D]$/i.test(o.nilai) && norm(x).startsWith(norm(o.nilai) + ' ')));
function teksJawab(s, ctx){
  const m = RE_TANYA.exec(s); if (!m) return mdChat(s);
  const pra = s.slice(0, m.index), sisa = s.slice(m.index + m[0].length).split('\n'), poin = [];
  // poin = butir bernomor (atau butir "-" kalau tak bernomor). Butir "-" di bawah poin bernomor = PILIHAN poin itu.
  const RE_NUM = /^\s*\d+[.)]\s+/, RE_DASH = /^\s*[-*]\s+/;
  // judul grup di sela poin ("*Sesi A (/kantor)*", "**Tim B:**", "### X"): dicatat & ditampilkan, daftar tidak putus.
  // Hanya dianggap judul kalau baris isi berikutnya poin bernomor (judul penutup / teks biasa tetap memutus daftar).
  const RE_GRUP = /^\s*(?:(\*\*|\*|_)(?!\s)(.+?)\1\s*:?|#{1,4}\s+(.+?))\s*$/, grup = [];
  const isiBerikut = j => { for (let k = j; k < sisa.length; k++) if (sisa[k].trim()) return k; return -1; };
  const grupSah = j => { if (j < 0 || RE_DASH.test(sisa[j]) || !RE_GRUP.test(sisa[j])) return false; const k = isiBerikut(j + 1); return k >= 0 && RE_NUM.test(sisa[k]); };
  let i = 0;
  for (; i < sisa.length; i++){ const b = sisa[i], P = poin[poin.length - 1];
    if (/^\s*$/.test(b)){ if (!poin.length) continue;
      const j = isiBerikut(i + 1), nx = j < 0 ? '' : sisa[j]; if (nx && (RE_NUM.test(nx) || RE_DASH.test(nx) || grupSah(j))) continue; break; }
    if (grupSah(i)){ const g = RE_GRUP.exec(b); grup.push({sebelum: poin.length, t: (g[2] || g[3] || '').trim()}); continue; }
    if (RE_DASH.test(b) && P && P.num){ P.sub.push(b.replace(RE_DASH, '')); continue; }
    if (RE_NUM.test(b) || RE_DASH.test(b)){ poin.push({t: b.replace(RE_NUM, '').replace(RE_DASH, ''), num: RE_NUM.test(b), n: RE_NUM.test(b) ? parseInt(b, 10) : 0, sub: []}); continue; }
    if (/^\s{2,}\S/.test(b) && P){ if (P.sub.length) P.sub[P.sub.length - 1] += ' ' + b.trim(); else P.t += ' ' + b.trim(); continue; }  // lanjutan baris
    break; }
  if (!poin.length) return mdChat(s);
  const pasca = sisa.slice(i).join('\n').replace(/^\n+/, '');
  const aktif = ctx && ctx.aktif, pilih = aktif && MCHAT.jawab.id === ctx.id ? MCHAT.jawab.p : {};
  let nRek = 0;
  const unik = poin.every(P => P.n > 0) && new Set(poin.map(P => P.n)).size === poin.length, kunci = k => unik ? poin[k].n : k + 1;   // nomor tulisan Master
  const li = poin.map((P, k) => { const saran = cabutSaran(P), os = aktif ? opsiPoinLengkap(P) : [];
    const rek = os.some(o => cocokSaran(o, saran)); if (rek) nRek++;
    const sub = P.sub.length ? `<ul class="msub">${P.sub.map(x => `<li>${teksChat(x)}</li>`).join('')}</ul>` : '';
    // label saran tampil kalau tak ada tombol yg bisa ditandai (blok lama / riwayat / saran di luar pilihan)
    const lbl = saran && !rek ? `<span class="msaran" title="Rekomendasi Master">${IK.bintang}saran: ${esc(saran)}</span>` : '';
    const judul = grup.filter(g => g.sebelum === k).map(g => `<li class="mgrup">${teksChat(g.t)}</li>`).join('');
    return `${judul}<li value="${kunci(k)}">${teksChat(P.t)}${lbl}${sub}${os.length ? `<span class="mopsi">${os.map(o => { const r = cocokSaran(o, saran);
      return `<button type="button" class="mop${pilih[kunci(k)] === o.nilai ? ' on' : ''}${r ? ' rek' : ''}"${r ? ' title="Disarankan Master"' : ''} data-id="${ctx.id}" data-p="${kunci(k)}" data-n="${poin.length}" data-v="${esc(o.nilai)}">${r ? IK.bintang : ''}${teksChat(o.label)}</button>`; }).join('')}</span>` : ''}</li>`; }).join('');
  const sudah = ctx && ctx.dijawab ? '<span class="mtsudah">sudah dijawab</span>' : '';
  const pakai = aktif && nRek ? `<button type="button" class="mpakai" data-id="${ctx.id}" title="Isi semua poin dengan pilihan yang disarankan (belum dikirim)">${IK.bintang}pakai semua saran</button>` : '';
  return mdChat(pra.replace(/\n+$/, '')) + `<span class="mtanya${ctx && ctx.dijawab ? ' lama' : ''}"><span class="mtj">Perlu kamu jawab${sudah}${pakai}</span><ol>${li}</ol></span>` + (pasca ? mdChat(pasca) : '');
}
// pilihan satu poin: dari teks poin itu sendiri, atau dari sub-butirnya ("- **A (biarin)**: ..." -> "A (biarin)")
function opsiPoinLengkap(P){
  const os = opsiPoin(P.t); if (os.length || P.sub.length < 2) return os;
  const xs = P.sub.map(x => { const m = x.match(/^\s*\*\*([^*\n]{1,40})\*\*/) || x.match(/^\s*([^:\n]{1,40}):/); return m ? m[1].trim() : null; }).filter(Boolean);
  return xs.length >= 2 ? [...new Set(xs)].slice(0, 6).map(t => ({label: t, nilai: (t.match(/^([A-D])(?=$|[\s(.:)])/) || [])[1] || t})) : [];
}
// pesan panjang (pembuka > LIPAT_MIN karakter): paragraf pembuka + blok "Perlu kamu jawab" tetap tampil, rinciannya dilipat.
// Status buka diingat per id di MCHAT.lengkap.
const LIPAT_MIN = 1400;
MCHAT.lengkap = new Set();
function isiPesan(teks, ctx, kunci){
  const m = RE_TANYA.exec(teks), pra = m ? teks.slice(0, m.index) : teks, tanya = m ? teks.slice(m.index) : '';
  if (pra.length <= LIPAT_MIN || kunci == null) return teksJawab(teks, ctx);
  const ps = pra.search(/\n\s*\n/); let kepala = ps > 60 && ps < 800 ? pra.slice(0, ps) : '';
  if (!kepala){ const k = pra.lastIndexOf('\n', 520); kepala = k > 80 ? pra.slice(0, k) : ''; }
  if ((kepala.match(/```/g) || []).length % 2) kepala = '';   // jangan memotong di tengah blok kode
  const badan = pra.slice(kepala.length).replace(/^\s+/, ''), buka = MCHAT.lengkap.has(kunci);
  const nb = badan.split('\n').filter(x => x.trim()).length;
  return mdChat(kepala) + `<div class="mlipat${buka ? ' buka' : ''}"><div class="isiL">${mdChat(badan)}</div><button type="button" class="mlebih" data-id="${esc(kunci)}" data-n="${nb}">${buka ? 'Sembunyikan rincian' : `Tampilkan rincian (${nb} baris)`}${IK.bawah}</button></div>`
    + (tanya ? teksJawab(tanya, ctx) : '');
}
const jamChat = w => new Date(w*1000).toLocaleTimeString('id-ID', {hour:'2-digit', minute:'2-digit'});
function tglChat(w){
  const d = new Date(w*1000), kini = new Date(), kemarin = new Date(Date.now() - 864e5);
  const hari = d.toDateString() === kini.toDateString() ? 'Hari ini' : d.toDateString() === kemarin.toDateString() ? 'Kemarin'
    : d.toLocaleDateString('id-ID', {weekday:'long', day:'numeric', month:'short'});
  return `${hari} · ${jamChat(w)}`;
}
const inisialChat = t => { const w = String(t || '?').match(/[A-Za-z0-9]+/g) || ['?']; return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase(); };
const hueChat = n => hashTeks(String(n || '')) % 360;
function avatarChat(p){
  return p.cm ? `<span class="ava mcm${avatarMaster() ? ' foto' : ''}" title="CEO">CEO${fotoMaster()}</span>` : `<span class="ava" style="--h:${hueChat(p.nama)}" title="${esc(p.nama)}">${esc(inisialChat(p.nama))}</span>`;
}
// item chat -> {p: pengirim (null = baris sistem di tengah), w, id, html}; susunChat menambah avatar/nama/jam, menggabung pesan beruntun
// dari pengirim yang sama (< 5 menit), dan memberi pemisah waktu kalau ganti hari atau jeda > 30 menit.
function susunChat(items){
  let h = '', prev = null, wAkhir = 0;
  for (const it of items){
    const w = it.w || wAkhir;
    if (w && (!wAkhir || w - wAkhir > 1800 || new Date(w*1000).toDateString() !== new Date(wAkhir*1000).toDateString())){ h += `<div class="mtgl">${esc(tglChat(w))}</div>`; prev = null; }
    if (w) wAkhir = w;
    if (!it.p){ h += it.html; prev = null; continue; }
    const P = it.p, lanjut = !!prev && prev.k === P.k && w - prev.w < 300, jam = w ? jamChat(w) : '';
    const nama = P.via ? `<b class="mnama chip" style="--h:${hueChat(P.nama)}">${esc(P.nama)}</b><span class="mvia">${IK.teruskan}diteruskan CEO</span>`
      : `<b class="mnama">${esc(P.nama || '')}</b>${P.balasKilat ? `<span class="mvia kl" title="Balasan langsung dari sesi (mode kilat)">${IK.kilat}balasan kilat</span>` : P.ke ? `<span class="mvia">ke ${esc(P.ke)}</span>` : ''}`;
    const kep = P.sisi === 'kiri' && !lanjut ? `<div class="mkep">${nama}${jam ? `<span class="mjam">${jam}</span>` : ''}</div>` : '';
    const kaki = P.sisi === 'kanan' ? `<div class="mkaki">${P.ke ? (P.kilat ? `<span class="ke kilat" title="Mode kilat: langsung ke sesi, tanpa Master">${IK.kilat}${esc(P.ke)}</span>` : `<span class="ke">${IK.teruskan}${esc(P.ke)}</span>`) : ''}${jam}</div>` : '';
    h += `<div class="mrow ${P.sisi}${lanjut ? ' lanjut' : ''}" data-eid="${esc(String(it.id ?? ''))}">${P.sisi === 'kiri' ? `<div class="mava">${lanjut ? '' : avatarChat(P)}</div>` : ''}<div class="mkol">${kep}${it.html}${kaki}</div></div>`;
    prev = {k: P.k, w};
  }
  return h;
}
const RE_DARI = /^\s*\[dari ([^\]\n]{1,40})\]\s*/;
function itemChat(e){
  const jam = `title="${jamChat(e.w)}"`;
  if (e.j === 'kamu'){ const g = (e.gambar || []).map(n => `<a href="/api/master/lampiran/${encodeURIComponent(n)}" target="_blank" rel="noopener"><img src="/api/master/lampiran/${encodeURIComponent(n)}" alt="lampiran" loading="lazy"></a>`).join('');
    return {p: {k: 'kamu', sisi: 'kanan', ke: e.ke, kilat: !!e.kilat}, w: e.w, id: e.id, html: `<div class="mg mg-kamu" ${jam}>${mdChat(e.teks)}${g ? `<span class="gbr">${g}</span>` : ''}</div>`}; }
  if (e.j === 'master' && /^\s*\[kilat dicatat\]\s*\.?\s*$/i.test(e.teks)) return null;   // Master hanya mencatat balasan kilat
  if (e.j === 'master'){ const d = e.teks.match(RE_DARI), teks = d ? e.teks.slice(d[0].length) : e.teks;
    const ctx = {id: e.id, aktif: e.id === MCHAT.tanyaAktif, dijawab: e.id !== MCHAT.tanyaAktif && RE_TANYA.test(e.teks)};
    return {p: d ? {k: 'via:' + d[1], sisi: 'kiri', nama: d[1], via: true} : {k: 'master', sisi: 'kiri', nama: 'CEO', cm: true}, w: e.w, id: e.id,
      html: `<div class="mg mg-master" ${jam}>${isiPesan(teks, ctx, 'm' + e.id)}</div>`}; }
  if (e.j === 'masuk'){ const kl = /^\s*\[kilat\]\s*/i.exec(e.teks), teks = kl ? e.teks.slice(kl[0].length) : e.teks;   // balasan percakapan kilat
    return {p: {k: 'in:' + e.dari, sisi: 'kiri', nama: e.dari, ke: kl ? '' : 'Master', balasKilat: !!kl}, w: e.w, id: e.id, html: `<div class="mg mg-masuk" ${jam}>${isiPesan(teks, null, 'i' + e.id)}</div>`}; }
  if (e.j === 'kirim'){ const r = e.teks.split('\n')[0].replace(/^\[via Kantor, kilat\]\s*/, '');
    return {p: null, w: e.w, id: e.id, html: `<details class="mk" ${jam}><summary><span class="ke">${e.kilat ? `<span class="kl" title="Mode kilat">${IK.kilat}</span>` : IK.teruskan} ${esc(e.ke)}</span><span class="r">${esc(r)}</span></summary><pre>${esc(e.teks)}</pre></details>`}; }
  return {p: null, w: e.w, id: e.id, html: `<div class="mx${e.j === 'galat' ? ' galat' : ''}" ${jam}>${esc(e.teks)}</div>`};
}
function itemRiwayat(x, k){
  const jam = x.w ? `title="${jamChat(x.w)}"` : '', nm = MCHAT.tujuan || 'Sesi';
  if (x.j === 'user') return {p: {k: 'kamu', sisi: 'kanan'}, w: x.w, html: `<div class="mg mg-kamu" ${jam}>${mdChat(x.teks)}</div>`};
  if (x.j === 'claude') return {p: {k: 's', sisi: 'kiri', nama: nm}, w: x.w, html: `<div class="mg mg-master" ${jam}>${isiPesan(x.teks, null, 'r' + (x.w || 0) + ':' + k)}</div>`};
  if (x.j === 'masuk') return {p: {k: 'in:' + x.dari, sisi: 'kiri', nama: x.dari, ke: nm}, w: x.w, html: `<div class="mg mg-masuk" ${jam}>${isiPesan(x.teks, null, 'ri' + (x.w || 0) + ':' + k)}</div>`};
  if (x.j === 'kirim'){ const ke = /^uds:/.test(x.ke) ? 'balasan ke pengirim' : x.ke, r = x.teks.split('\n')[0];
    return {p: null, w: x.w, html: `<details class="mk" ${jam}><summary><span class="ke">${IK.teruskan} ${esc(ke)}</span><span class="r">${esc(r)}</span></summary><pre>${esc(x.teks)}</pre></details>`}; }
  if (x.j === 'alat') return {p: null, w: x.w, html: `<div class="mx" ${jam}>alat: ${esc(x.nama.join(', '))}${x.n > 1 ? ` (${x.n}x)` : ''}</div>`};
  return null;
}
const barisChat = e => susunChat([itemChat(e)]);
const barisRiwayat = (x, k) => { const it = itemRiwayat(x, k); return it ? susunChat([it]) : ''; };
function gambarTab(){
  const ada = !!MCHAT.tujuan; $('mTab').classList.toggle('ada', ada);
  if (!ada) MCHAT.lihat = 'master';
  const [bm, br] = $('mTab').querySelectorAll('button');
  bm.classList.toggle('on', MCHAT.lihat !== 'riwayat'); br.classList.toggle('on', MCHAT.lihat === 'riwayat');
  bm.classList.toggle('baru', !!MCHAT.belumTab && MCHAT.lihat === 'riwayat');
  br.textContent = 'Riwayat ' + (MCHAT.tujuan || ''); br.title = `Percakapan sesi ${MCHAT.tujuan || ''} (baca saja)`;
}
MCHAT.jawab = {id: null, p: {}, teks: ''};
function hitungTanyaAktif(){
  const iT = MCHAT.ev.map(e => e.j === 'master' && RE_TANYA.test(e.teks)).lastIndexOf(true);
  const ada = iT >= 0 && !MCHAT.ev.slice(iT + 1).some(e => e.j === 'kamu');
  MCHAT.tanyaAktif = ada ? MCHAT.ev[iT].id : null;
}
function gambarChat(gulir){
  hitungTanyaAktif();
  const log = $('mLog'), bawah = gulir || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  gambarTab();
  if (MCHAT.lihat === 'riwayat' && MCHAT.tujuan){
    const r = MCHAT.riw;
    $('mDot').className = 'dot d-' + (r && r.status === 'sibuk' ? 'sibuk' : 'siap');
    $('mStatus').textContent = `${MCHAT.tujuan} ${r ? (r.status === 'sibuk' ? 'sedang kerja' : 'siap') : '...'}`;
    log.innerHTML = !r || r.nama !== MCHAT.tujuan ? '<div class="mkosong">memuat riwayat...</div>'
      : `<div class="mriwket">${r.item.length} pesan terakhir sesi ${esc(r.nama)} · baca saja · kirim tetap lewat CEO</div>`
        + (r.item.length ? susunChat(r.item.map(itemRiwayat).filter(Boolean)) : `<div class="mkosong">${esc(r.pesan || 'Belum ada percakapan.')}</div>`);
    if (bawah) log.scrollTop = log.scrollHeight;
    return;
  }
  $('mDot').className = 'dot d-' + (MCHAT.status || 'mati');
  $('mStatus').innerHTML = !MCHAT.dimuat ? 'Server belum mendukung chat CEO'
    : MCHAT.status === 'sibuk' ? 'CEO berpikir<span class="ketik"><i></i><i></i><i></i></span>' : esc(STATUS_M[MCHAT.status] || MCHAT.status);
  $('mStatus').title = MCHAT.galat || (MCHAT.status === 'mati' ? 'Menyala otomatis saat kamu mengirim pesan' : '');
  const lamaTampil = MCHAT.idTampil;
  // Master sedang memproses: gelembung "mengetik" di bawah (ikut gabung dengan pesan Master sebelumnya)
  const items = MCHAT.ev.map(itemChat).filter(Boolean);
  if (MCHAT.kurir === 'sibuk' || MCHAT.kurirAntre > 0) items.push({p: null, w: Date.now()/1000, html: `<div class="mx mantar">${IK.kilat} mengantar pesan kilat${MCHAT.kurirAntre > 0 ? ` (${MCHAT.kurirAntre} antre)` : ''}...</div>`});
  if (MCHAT.status === 'sibuk') items.push({p: {k: 'master', sisi: 'kiri', nama: 'CEO', cm: true}, w: Date.now()/1000, id: 'ketik',
    html: '<div class="mg mg-master"><span class="mketik"><span class="titik"><i></i><i></i><i></i></span>CEO sedang mengetik</span></div>'});
  log.innerHTML = MCHAT.ev.length ? susunChat(items) : `<div class="mkosong">Master adalah koordinator: ia melihat sesi Claude yang aktif, meneruskan tugasmu ke sesi yang cocok, menunggu balasannya, lalu merangkum di sini.<br><br>Contoh: <i>sesi apa saja yang aktif?</i><br><br>Tindakan berisiko (upload, publish, hapus, push) tetap kamu konfirmasi langsung di sesi tujuan.</div>`;
  if (lamaTampil != null) log.querySelectorAll('[data-eid]').forEach(c => { const id = +c.dataset.eid; if (id > lamaTampil) c.classList.add('anim-masuk'); });
  if (MCHAT.ev.length) MCHAT.idTampil = Math.max(MCHAT.idTampil || 0, ...MCHAT.ev.map(e => e.id || 0));
  if (bawah) log.scrollTop = log.scrollHeight;
}
function tandaBelum(){ $('bMaster').classList.toggle('baru', MCHAT.belum); }
async function ambilChat(){
  clearTimeout(MCHAT.timer);
  if (MCHAT.sedang){ MCHAT.ulang = true; return; }  // satu permintaan saja; panggilan susulan diulang sesudahnya
  MCHAT.sedang = true;
  try {
    const r = await fetch('/api/master?sejak=' + MCHAT.akhir, {cache:'no-store'});
    if (r.ok){ const j = await r.json();
      if (j.akhir < MCHAT.akhir){ MCHAT.ev = []; MCHAT.akhir = 0; }  // riwayat server direset: muat ulang dari awal
      const baru = (j.ev || []).filter(e => e.id > MCHAT.akhir), berubah = baru.length || j.status !== MCHAT.status || j.galat !== MCHAT.galat || !MCHAT.dimuat || (j.kurir || 'mati') !== MCHAT.kurir;
      if (MCHAT.dimuat) for (const e of baru){
        if (e.j === 'kirim') lempar('tombak', leadMaster(), cariLead(e.ke));
        if (e.j === 'masuk' && !laporKeCEO(cariLead(e.dari))) lempar('panah', cariLead(e.dari), leadMaster());   // kantor: lapor langsung ke meja CEO
        if (!MCHAT.buka && (e.j === 'master' || e.j === 'masuk')) MCHAT.belum = true;
        if (MCHAT.lihat === 'riwayat' && (e.j === 'master' || e.j === 'masuk')) MCHAT.belumTab = true;
      }
      MCHAT.ev = MCHAT.ev.concat(baru).slice(-400); if (baru.length) MCHAT.akhir = baru[baru.length - 1].id;
      MCHAT.status = j.status; MCHAT.galat = j.galat || ''; MCHAT.dimuat = true; MCHAT.kurir = j.kurir || 'mati'; MCHAT.kurirAntre = j.kurirAntre || 0;
      tandaBelum(); if (berubah && MCHAT.buka) gambarChat(false);
      if (baru.length || berubah) gambarSaran();  // balasan baru / status berubah -> konteks saran bisa berubah
    }
  } catch (e) { /* server mati / lama: coba lagi nanti */ }
  MCHAT.sedang = false;
  if (MCHAT.ulang){ MCHAT.ulang = false; ambilChat(); return; }
  MCHAT.timer = setTimeout(ambilChat, MCHAT.buka ? 1500 : 5000);
}
async function postMaster(jalur, isi){
  const r = await postToken(jalur, {headers:{'Content-Type':'application/json'}, body:JSON.stringify(isi || {})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.galat || j.error || ('HTTP ' + r.status));
  return j;
}
function galatForm(pesan){ const g = $('mGalat'); g.textContent = pesan || ''; g.classList.toggle('ada', !!pesan); }
$('mTeks').addEventListener('input', () => galatForm(''));
function galatChat(pesan){ if (/^Gagal mengirim/.test(pesan)) galatForm(pesan + ' - teksmu dikembalikan ke kotak ketik, belum terkirim.'); MCHAT.lihat = 'master'; MCHAT.ev.push({id:MCHAT.akhir, w:Date.now()/1000, j:'galat', teks:pesan}); gambarChat(true); }
// lampiran gambar: Ctrl+V di kotak ketik -> pratinjau (bisa dibatalkan) -> saat kirim diunggah ke /api/master/lampiran,
// lalu nama filenya ikut di /api/master/kirim. Server menyisipkan jalur absolutnya ke pesan untuk Master.
const LAMP_MAKS = 4, LAMP_BYTE = 8 * 1024 * 1024, LAMP_TIPE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
MCHAT.lamp = [];  // {blob, url}
function gambarLamp(){
  const el = $('mLamp'); el.classList.toggle('ada', MCHAT.lamp.length > 0);
  el.innerHTML = MCHAT.lamp.map((l, i) => `<span class="mli"><img src="${l.url}" alt="pratinjau"><button type="button" data-i="${i}" title="Batalkan gambar ini" aria-label="Batalkan gambar">&times;</button></span>`).join('')
    + (MCHAT.lamp.length ? `<span class="mlket">${MCHAT.lamp.length} gambar ikut terkirim</span>` : '');
}
function buangLamp(i){ const l = MCHAT.lamp.splice(i, 1)[0]; gambarLamp(); if (l) URL.revokeObjectURL(l.url); }
$('mLamp').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) buangLamp(+b.dataset.i); });
$('mTeks').addEventListener('paste', e => {
  const cd = e.clipboardData; if (!cd) return;
  const gbr = [...cd.items].filter(it => it.kind === 'file' && LAMP_TIPE.includes(it.type)).map(it => it.getAsFile()).filter(Boolean);
  if (!gbr.length) return;  // tempel teks biasa
  if (!cd.getData('text/plain')) e.preventDefault();  // tangkapan layar: jangan tempel nama file
  for (const f of gbr){
    if (MCHAT.lamp.length >= LAMP_MAKS){ galatChat(`Maksimal ${LAMP_MAKS} gambar per pesan.`); break; }
    if (f.size > LAMP_BYTE){ galatChat('Gambar lebih dari 8 MB, tidak dilampirkan.'); continue; }
    MCHAT.lamp.push({blob: f, url: URL.createObjectURL(f)});
  }
  gambarLamp();
});
async function unggahLamp(l){
  const r = await postToken('/api/master/lampiran', {headers:{'Content-Type': l.blob.type || 'application/octet-stream'}, body:l.blob});
  const j = await r.json().catch(() => ({}));
  if (r.status === 413) throw new Error(/maks 19 KB/.test(j.error || '')
    ? 'server masih versi lama tanpa fitur gambar - restart server lalu muat ulang halaman'
    : `gambar ${(l.blob.size / 1048576).toFixed(1)} MB terlalu besar (maks 8 MB)`);
  if (r.status === 403) throw new Error((j.error || 'ditolak') + ' (server sempat direstart? muat ulang halaman)');
  if (r.status === 404) throw new Error('server belum mendukung lampiran gambar - restart server lalu muat ulang halaman');
  if (!r.ok || !j.nama) throw new Error(j.error || ('HTTP ' + r.status));
  return j.nama;
}
$('mForm').addEventListener('submit', async e => {
  e.preventDefault(); const ta = $('mTeks'), teks = ta.value.trim(), lamp = MCHAT.lamp.slice();
  if ((!teks && !lamp.length) || MCHAT.mengirim) return;
  const kilat = !!(MCHAT.kilat && MCHAT.tujuan);
  MCHAT.mengirim = true; $('mKirim').disabled = true; ta.value = ''; galatForm(''); if (kilat) MCHAT.kurir = 'sibuk'; else MCHAT.status = 'sibuk'; gambarChat(true);
  try {
    const lampiran = [];
    for (const l of lamp) lampiran.push(await unggahLamp(l));
    await postMaster('/api/master/kirim', kilat ? {teks, lampiran, tujuan: MCHAT.tujuan, kilat: true} : {teks, lampiran, tujuan: MCHAT.tujuan || ''});
    if (MCHAT.lihat === 'riwayat'){ MCHAT.lihat = 'master'; MCHAT.belumTab = false; gambarChat(true); }
    MCHAT.lamp = MCHAT.lamp.filter(l => !lamp.includes(l)); gambarLamp();
    for (const l of lamp) URL.revokeObjectURL(l.url);
  } catch (er) { if (!ta.value) ta.value = teks; galatChat('Gagal mengirim: ' + er.message); }
  MCHAT.mengirim = false; $('mKirim').disabled = false;
  ambilChat();
});
$('mLog').addEventListener('click', e => {
  const l = e.target.closest('.mlebih');
  if (l){ const id = l.dataset.id, buka = !MCHAT.lengkap.has(id); if (buka) MCHAT.lengkap.add(id); else MCHAT.lengkap.delete(id);
    l.closest('.mlipat').classList.toggle('buka', buka); l.innerHTML = (buka ? 'Sembunyikan rincian' : `Tampilkan rincian (${l.dataset.n} baris)`) + IK.bawah; return; }
  const sl = e.target.closest('.msalin, .mcopy');
  if (sl){ const teks = sl.classList.contains('msalin') ? sl.parentElement.querySelector('pre').innerText : sl.dataset.salin;
    navigator.clipboard?.writeText(teks).then(() => { sl.classList.add('tersalin'); if (sl.classList.contains('msalin')) sl.textContent = 'tersalin';
      setTimeout(() => { sl.classList.remove('tersalin'); if (sl.classList.contains('msalin')) sl.textContent = 'salin'; }, 1300); }).catch(() => {});
    return; }
  const pk = e.target.closest('.mpakai');
  if (pk){ const blok = pk.closest('.mtanya'), id = +pk.dataset.id; let n = 1;
    if (MCHAT.jawab.id !== id) MCHAT.jawab = {id, p: {}, teks: ''};
    blok.querySelectorAll('.mop.rek').forEach(b => { MCHAT.jawab.p[+b.dataset.p] = b.dataset.v; n = +b.dataset.n; });
    isiJawab(n); if (n === 1 && MCHAT.jawab.p[1] && !MCHAT.mengirim) $('mForm').requestSubmit(); return; }
  const b = e.target.closest('.mop'); if (!b) return;
  const id = +b.dataset.id, p = +b.dataset.p, n = +b.dataset.n;
  if (MCHAT.jawab.id !== id) MCHAT.jawab = {id, p: {}, teks: ''};
  if (MCHAT.jawab.p[p] === b.dataset.v) delete MCHAT.jawab.p[p]; else MCHAT.jawab.p[p] = b.dataset.v;
  isiJawab(n); if (n === 1 && MCHAT.jawab.p[1] && !MCHAT.mengirim) $('mForm').requestSubmit();
});
// tulis jawaban terpilih ke kotak ketik ("1. x\n2. y"; satu poin = teksnya saja)
function isiJawab(n){
  const ta = $('mTeks');
  const ks = Object.keys(MCHAT.jawab.p).map(Number).sort((a, c) => a - c);
  const baru = n === 1 ? (MCHAT.jawab.p[1] || '') : ks.map(k => `${k}. ${MCHAT.jawab.p[k]}`).join('\n');
  // ganti hanya bagian yg tadi diisi otomatis; teks tambahan user di bawahnya tetap
  const lama = MCHAT.jawab.teks, v = ta.value;
  ta.value = !v.trim() || v === lama ? baru : (lama && v.startsWith(lama) ? baru + v.slice(lama.length) : baru + (baru ? '\n' : '') + v);
  MCHAT.jawab.teks = baru; galatForm('');
  gambarChat(false); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
}
$('mTeks').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); $('mForm').requestSubmit(); } });
$('mMenuB').onclick = e => { e.stopPropagation(); $('mMenu').classList.toggle('buka'); };
document.addEventListener('click', e => { if (!e.target.closest('#mMenu')) $('mMenu').classList.remove('buka'); });
$('mUlang').onclick = async () => { $('mMenu').classList.remove('buka'); if (!confirm('Hentikan proses Master? Kiriman berikutnya melanjutkan percakapan yang sama.')) return;
  try { await postMaster('/api/master/ulang'); } catch (er) { galatChat('Gagal: ' + er.message); } ambilChat(); };
$('mBaru').onclick = async () => { $('mMenu').classList.remove('buka'); if (!confirm('Mulai percakapan baru? Master melupakan konteks percakapan lama (riwayat di panel tetap ada).')) return;
  try { await postMaster('/api/master/baru'); } catch (er) { galatChat('Gagal: ' + er.message); } ambilChat(); };

// sesi tujuan: chip dari /api/master/sesi (registry sesi Claude Code, nama = nama di ListAgents). Klik = pesan berikutnya
// diawali "[Tujuan: X]" sehingga Master langsung meneruskan ke X. Pilihan menetap sampai dibatalkan / diklik lagi.
MCHAT.sesi = []; MCHAT.tujuan = '';
MCHAT.kilat = false;
try { MCHAT.kilat = localStorage.getItem('kantorKilat') === '1'; } catch (e) {}
function gambarSesi(){
  // kantor: daftar tujuan VERTIKAL di kolom kiri panel chat. Hanya sesi LEAD: sesi yang punya `induk` (fork, dari baris pertama
  // transkripnya) disaring; sesi yang belum ada di data agen tetap ditampilkan. Fork yang sedang dipilih (lewat detail / Perlu jawaban)
  // tampil terpisah di atas supaya tujuan tetap terlihat.
  const el = $('mSesi');
  if (MCHAT.tujuan && !MCHAT.sesi.some(x => x.nama === MCHAT.tujuan)) MCHAT.tujuan = '';  // sesi tujuan sudah tutup
  const ag = (() => { try { return semuaAgen(); } catch (e) { return []; } })();
  const agenDari = nama => ag.find(a => a.peran === 'Lead' && a.status !== 'selesai' && (a.deskripsi === nama || a.judul_sesi === nama));
  const pembantu = n => /^(ringkas|saran|kurir|ping)-/i.test(n);   // proses claude -p milik Kantor (ringkasan Haiku, saran, kurir): bukan sesi kerja
  const lead = urutChat(MCHAT.sesi.filter(x => { if (pembantu(x.nama)) return false; const a = agenDari(x.nama); return !a || peranTampil(a) !== 'Fork'; }));   /* aktivitas terakhir di atas */
  const forkDipilih = MCHAT.tujuan && !lead.some(x => x.nama === MCHAT.tujuan) ? MCHAT.sesi.find(x => x.nama === MCHAT.tujuan) : null;
  const ava = (nama, st, kls = '') => `<span class="mav2 ${kls}${avatarUrl(nama) ? ' foto' : ''}" style="--h:${hashTeks(nama) % 360}">${esc(inisial(nama))}${fotoAva(nama)}<i class="${st}"></i></span>`;   // avatar ala Teams + titik status
  const chip = x => `<button type="button" class="msc${x.nama === MCHAT.tujuan ? ' on' : ''}" data-nama="${esc(x.nama)}" title="${esc(x.nama)} - ${x.status === 'sibuk' ? 'sedang kerja' : 'siap'}; klik untuk ${x.nama === MCHAT.tujuan ? 'membatalkan' : 'mengirim pesan berikutnya ke sesi ini'}">${ava(x.nama, x.status === 'sibuk' ? 'sibuk' : 'siap')}<span class="mnm">${esc(x.nama)}<small>${x.status === 'sibuk' ? 'Sedang kerja' : 'Tersedia'}</small></span><time class="mwkt">${jamDaftar(waktuChat(x.nama))}</time></button>`;
  const tidur = ag.filter(bisaBangun).filter(a => peranTampil(a) !== 'Fork' && !MCHAT.sesi.some(x => x.nama === a.deskripsi)).sort((p, q) => (q.akhir || 0) - (p.akhir || 0)).slice(0, 6)
    .map(a => { const sid = a.id.slice(5), s = BANGUN.st[sid], proses = s && s.status === 'membangunkan';
      return `<button type="button" class="msc mati${proses ? ' proses' : ''}" data-bangun="${esc(sid)}" title="Sesi ini sedang tidur - klik untuk membangunkannya di Claude Desktop">${ava(a.deskripsi, 'tidur', 'abu')}<span class="mnm">${esc(a.deskripsi)}<small>${proses ? 'Membangunkan...' : 'Tidur, klik untuk bangunkan'}</small></span></button>`; });
  el.innerHTML = `<div class="mkep2">Chat</div>`
    + `<button type="button" class="msc batal msc-ceo${MCHAT.tujuan ? '' : ' on'}" title="Pesan ke CEO; CEO yang meneruskan ke sesi lain"><span class="mav2 cm${avatarMaster() ? ' foto' : ''}">CEO${fotoMaster()}<i class="${MCHAT.status === 'sibuk' ? 'sibuk' : MCHAT.status === 'mati' ? 'tidur' : 'siap'}"></i></span><span class="mnm">CEO<small>Koordinator semua sesi</small></span></button>`
    + (MCHAT.tujuan ? `<button type="button" class="mkilat${MCHAT.kilat ? ' on' : ''}" title="${MCHAT.kilat ? 'Kilat NYALA: pesan langsung ke sesi apa adanya, tanpa dirapikan Master (lebih cepat). Klik untuk mematikan.' : 'Kilat mati: pesan lewat CEO (dirapikan dulu). Klik untuk kirim langsung ke sesi.'}">${IK.kilat}Kilat</button>` : '')
    + (forkDipilih ? `<div class="mkep2">Fork terpilih</div>${chip(forkDipilih)}` : '')
    + `<div class="mkep2">Lead (${lead.length})</div>`
    + (lead.length ? lead.map(chip).join('') : '<span class="lbl2">tidak ada sesi lain yang aktif</span>')
    + (tidur.length ? `<div class="mkep2">Sesi tidur</div>${tidur.join('')}` : '');
  $('mTeks').placeholder = MCHAT.tujuan ? (MCHAT.kilat ? `Langsung ke ${MCHAT.tujuan} (kilat, tanpa Master)...` : `Pesan untuk ${MCHAT.tujuan} (lewat CEO)...`) : 'Tulis ke CEO... (Enter kirim, Shift+Enter baris baru, Ctrl+V tempel gambar)';
}
async function ambilSesi(){
  try { const r = await fetch('/api/master/sesi', {cache:'no-store'}); if (r.ok){ MCHAT.sesi = (await r.json()).sesi || []; gambarSesi(); } } catch (e) {}
}
MCHAT.lihat = 'master'; MCHAT.riw = null;
async function ambilRiwayat(){
  const nama = MCHAT.tujuan; if (!nama) return;
  try { const r = await fetch('/api/master/riwayat?nama=' + encodeURIComponent(nama), {cache:'no-store'}); const j = await r.json();
    if (nama !== MCHAT.tujuan) return;
    const lama = JSON.stringify(MCHAT.riw); MCHAT.riw = r.ok ? j : {nama, status:'siap', item:[], pesan: j.error || 'Riwayat tidak bisa dibaca.'};
    if (JSON.stringify(MCHAT.riw) !== lama){ if (MCHAT.lihat === 'riwayat') gambarChat(false); gambarSaran(); }
  } catch (e) {}
}
setInterval(() => { if (MCHAT.buka && MCHAT.tujuan) ambilRiwayat(); }, 4000);

// saran pesan berikutnya (gratis, tanpa model): aturan sederhana dari jawaban terakhir sesi tujuan.
// Klik saran = mengisi kotak ketik (tidak langsung terkirim).
// konteks saran = pesan TERBARU tentang sesi tujuan: jawaban terakhir di riwayat sesi itu ATAU ringkasan Master
// "[dari X] ..." / pesan masuk dari X di panel Chat Master, mana yg lebih baru. Hanya paragraf penutup yg dibaca.
function konteksSaran(r){
  const nama = (MCHAT.tujuan || '').toLowerCase(), it = r.item || [];
  const c = [...it].reverse().find(x => x.j === 'claude');
  const m = [...MCHAT.ev].reverse().find(e => (e.j === 'master' && e.teks.toLowerCase().startsWith('[dari ' + nama + ']'))
    || (e.j === 'masuk' && (e.dari || '').toLowerCase() === nama));
  const pilih = !c ? m : !m ? c : ((m.w || 0) > (c.w || 0) ? m : c);
  return pilih ? {teks: pilih.teks, w: pilih.w || 0} : null;
}
function ekorSaran(t){
  // paragraf penutup tanpa tautan / URL / kode; maksimal 3 baris terakhir yg berisi teks
  t = t.replace(/\[[^\]]*\]\([^)]*\)/g, '').replace(/https?:\/\/\S+/g, '').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const baris = t.split('\n').map(b => b.trim()).filter(Boolean);
  return baris.slice(-3).join('\n').slice(-450);
}
function saranDari(r){
  if (!r || !r.item) return [];
  const it = r.item, akhir = it[it.length - 1];
  const out = [], tambah = (...xs) => { for (const x of xs) if (x && !out.includes(x) && out.length < 4) out.push(x); };
  // sesi masih bekerja (atau pesan terakhir dari user / alat): saran status saja
  if (r.status === 'sibuk' || (akhir && akhir.j !== 'claude')){ tambah('status sekarang?', 'ringkas yang sudah selesai'); return out; }
  const k = konteksSaran(r); if (!k){ tambah('lanjut'); return out; }
  const ekor = ekorSaran(k.teks), el = ekor.toLowerCase();
  // yg sudah user kirim ke sesi ini SESUDAH konteks itu -> jangan disarankan lagi
  const sudah = new Set([...it.filter(x => x.j === 'user' && (x.w || 0) > k.w).map(x => x.teks),
    ...MCHAT.ev.filter(e => e.j === 'kamu' && e.ke === MCHAT.tujuan && (e.w || 0) > k.w).map(e => e.teks)].map(x => x.trim().toLowerCase()));
  const tambahBaru = (...xs) => tambah(...xs.filter(x => !sudah.has(x.toLowerCase())));
  const tanya = /\?/.test(ekor), ajak = tanya || /\b(bilang|kabari|kalau (mau|setuju|perlu)|mau (aku|saya|kulanjut)|setuju|pilih(lah)?\s+(opsi|[a-d]\b)|boleh(kah)? (aku|saya))/i.test(ekor);
  // 1) kata yg dikutip dalam ajakan: bilang "restart" / ketik **commit** -> persis itu
  for (const m of ekor.matchAll(/(?<!\b(?:saya|aku|sudah|kami)\s+)\b(?:bilang|ketik)(?:kan)?\s+(?:\*\*)?["“']([^"”'\n]{1,30})["”']/gi)) tambahBaru(m[1].trim());
  if (ajak){
    // 2) pilihan A-D hanya kalau ada pertanyaan / ajakan memilih
    const opsi = [...new Set([...k.teks.matchAll(/(?:^|\n)\s*(?:[-*]\s*)?(?:\*\*)?(?:opsi\s+)?\(?([A-D])[.)](?:\*\*)?\s/gi)].map(m => m[1].toUpperCase()))];
    if (opsi.length >= 2) tambahBaru(...opsi.slice(0, 3).map(o => 'pilih ' + o));
    // 3) aksi yg disebut di ajakan penutup
    if (/\brestart\b/.test(el)) tambahBaru('restart');
    if (/\bcommit\b/.test(el)) tambahBaru('commit');
    if (/\bpush\b/.test(el)) tambahBaru('push');
    if (/\bupload\b/.test(el)) tambahBaru('upload');
    if (/\b(pr|pull request)\b/.test(el)) tambahBaru('bikin PR');
    if (opsi.length < 2) tambahBaru('ya, gas', 'jangan dulu');  // ada pilihan A-D: ya/tidak tak relevan
  } else if (/\b(error|galat|gagal|tidak bisa|belum bisa)\b/.test(el)){
    tambahBaru('coba perbaiki', 'apa penyebabnya?');
  } else {
    // laporan selesai tanpa pertanyaan
    tambahBaru('tes hasilnya', 'lanjut', 'ringkas hasil terakhir');
  }
  return out;
}
// Saran AI (Haiku, lewat POST /api/master/saran): dipanggil HANYA saat konteks berubah (sesi dipilih / balasan baru),
// tidak polling; hasil di-cache per konteks. Selama menunggu / kalau gagal / kalau dimatikan -> saran aturan di atas.
// Saklar "AI" di baris saran, diingat di localStorage.kantorSaranAI.
MCHAT.saranAI = new Map(); MCHAT.saranMinta = ''; MCHAT.saranGagal = new Set();
try { MCHAT.aiNyala = localStorage.getItem('kantorSaranAI') !== '0'; } catch (e) { MCHAT.aiNyala = true; }
function kunciSaran(){
  // konteks: ada tujuan -> jam pesan terakhir di riwayat sesi itu; tanpa tujuan -> jam balasan Master terakhir.
  // (jangan ikut semua event panel: Master yg sibuk meneruskan pesan lain akan terus mengubah kunci)
  if (MCHAT.tujuan){ const r = MCHAT.riw && MCHAT.riw.nama === MCHAT.tujuan ? MCHAT.riw : null;
    return MCHAT.tujuan + '|' + (r && r.item.length ? (r.item[r.item.length - 1].w || 0) : 0); }
  return '|' + Math.max(0, ...MCHAT.ev.filter(e => e.j === 'master' || e.j === 'masuk').map(e => e.w || 0));
}
function siapSaranAI(){
  // jangan minta saran selagi lawan bicara masih bekerja (konteks belum final)
  if (MCHAT.tujuan){ const r = MCHAT.riw; if (!r || r.nama !== MCHAT.tujuan || r.status === 'sibuk') return false;
    const a = r.item[r.item.length - 1]; return !a || a.j === 'claude'; }
  return MCHAT.status !== 'sibuk' && MCHAT.ev.some(e => e.j === 'master');
}
async function mintaSaranAI(kunci){
  MCHAT.saranMinta = kunci; gambarSaranUI();  // satu permintaan sekaligus (lihat gambarSaran)
  try { const r = await postToken('/api/master/saran', {headers:{'Content-Type':'application/json'}, body:JSON.stringify({nama: MCHAT.tujuan || ''})});
    const j = await r.json().catch(() => ({}));
    if (r.ok && Array.isArray(j.saran) && j.saran.length){ MCHAT.saranAI.set(kunci, {xs: j.saran, biaya: j.biaya || 0, total: j.total, jumlah: j.jumlah, cache: !!j.cache, tujuan: kunci.split('|')[0]}); if (MCHAT.saranAI.size > 40) MCHAT.saranAI.delete(MCHAT.saranAI.keys().next().value); }
    else if (j.mati){ MCHAT.aiMatiServer = true; }
    else MCHAT.saranGagal.add(kunci);  // gagal / server sibuk: jangan diulang utk konteks yg sama
  } catch (e) { MCHAT.saranGagal.add(kunci); }
  if (MCHAT.saranMinta === kunci) MCHAT.saranMinta = '';
  gambarSaran();  // konteks bisa sudah berubah selama menunggu -> minta lagi kalau perlu (tetap satu per satu)
}
function gambarSaran(){
  const kunci = kunciSaran();
  if (MCHAT.aiNyala && !MCHAT.aiMatiServer && !MCHAT.saranAI.has(kunci) && !MCHAT.saranGagal.has(kunci) && !MCHAT.saranMinta && siapSaranAI()) mintaSaranAI(kunci);
  gambarSaranUI();
}
function gambarSaranUI(){
  const el = $('mSaran'), kunci = kunciSaran(), aiOn = MCHAT.aiNyala && !MCHAT.aiMatiServer;
  // hasil persis utk konteks ini; kalau belum ada, hasil AI terakhir utk tujuan yg sama (sambil menunggu yg baru)
  const ai = !aiOn ? null : MCHAT.saranAI.get(kunci) || [...MCHAT.saranAI.values()].reverse().find(v => v.tujuan === (MCHAT.tujuan || '')) || null;
  const aturan = MCHAT.tujuan && MCHAT.riw && MCHAT.riw.nama === MCHAT.tujuan ? saranDari(MCHAT.riw) : [];
  const xs = ai ? ai.xs : aturan, memuat = MCHAT.aiNyala && MCHAT.saranMinta === kunci;
  const ada = xs.length > 0 || memuat || (MCHAT.aiNyala && MCHAT.buka && (MCHAT.tujuan || MCHAT.ev.length));
  el.classList.toggle('ada', !!ada);
  const label = ai ? 'Saran AI:' : memuat ? 'Saran (AI memuat...):' : 'Saran:';
  const tAI = MCHAT.aiMatiServer ? 'Saran AI dimatikan di server (SARAN_MODEL = False)'
    : MCHAT.aiNyala ? `Saran AI nyala (Haiku). Klik untuk mematikan.${ai ? ` Saran ini: ${ai.cache ? 'dari cache, 0' : '$' + ai.biaya.toFixed(5)}; sejak server menyala: ${ai.jumlah ?? '-'} saran, $${(ai.total ?? 0).toFixed(4)}` : ''}`
    : 'Saran AI mati: pakai aturan sederhana (gratis). Klik untuk menyalakan.';
  el.innerHTML = `<button type="button" class="msr-ai${MCHAT.aiNyala && !MCHAT.aiMatiServer ? ' on' : ''}" title="${esc(tAI)}">AI</button><span class="lbl2">${label.replace(/:$/, '')}</span>`
    + xs.map(x => `<button type="button" class="msr" title="Kirim langsung">${esc(x)}</button>`).join('');
}
// ═════ PERLU JAWABAN ═════
// /api/master/perlu tiap 8 dtk: sesi yg bertanya / mungkin menunggu izin. Klik item = buka Chat Master, pilih sesi itu
// sebagai tujuan, lihat riwayat + saran. x = sembunyikan item itu (sampai ada pertanyaan baru). Tidak ada tombol
// "setujui": izin alat tetap diberikan user langsung di sesinya.
const PERLU = {item: [], tutup: new Set(), ciut: false, judul: document.title};
try { PERLU.tutup = new Set(JSON.parse(localStorage.getItem('kantorPerluTutup') || '[]')); PERLU.ciut = localStorage.getItem('kantorPerluCiut') === '1'; } catch (e) {}
const kunciPerlu = x => x.nama + '|' + (x.w || 0) + '|' + x.jenis;
function gambarPerlu(){
  const xs = PERLU.item.filter(x => !PERLU.tutup.has(kunciPerlu(x))), el = $('perlu');
  el.classList.toggle('ada', xs.length > 0); el.classList.toggle('ciut', PERLU.ciut);
  document.title = xs.length ? `(${xs.length}) ${PERLU.judul}` : PERLU.judul;
  if (!xs.length) return;
  el.querySelector('.jml').textContent = xs.length;
  const nDlg = xs.filter(x => x.jenis === 'dialog').length; el.classList.toggle('ada-dialog', nDlg > 0);
  el.querySelector('.pkep>span:nth-child(2)').textContent = nDlg ? 'Butuh jawabanmu' : 'Perlu jawabanmu';
  if (nDlg) document.title = `(${xs.length}) Butuh jawabanmu - ${PERLU.judul}`;
  el.querySelector('.pdaf').innerHTML = xs.map(x => x.jenis === 'dialog' ? pitDialog(x) : `<div class="pit" data-nama="${esc(x.nama)}" title="${esc(x.nama)}: ${esc(x.teks)}&#10;(klik untuk membuka sesinya di chat CEO)">
    <span class="jn jn-${x.jenis}">${x.jenis === 'izin' ? 'izin?' : 'tanya'}</span>
    <span class="isi"><b>${esc(x.nama)}</b> <span class="w">${x.w ? jamChat(x.w) : ''}</span><span class="q">${esc(x.teks)}</span></span>
    <button class="x" data-k="${esc(kunciPerlu(x))}" title="Sembunyikan sampai ada pertanyaan baru" aria-label="Sembunyikan">${IK.tutup}</button></div>`).join('');
}
// Kartu dialog: pertanyaan + pilihan dibaca server dari transkrip (AskUserQuestion) / nama alat (izin). TIDAK ada tombol
// jawab: dialog dijawab user di sesinya; "Buka sesi" memindahkan Claude Desktop ke sesi itu (POST /api/sesi/buka).
function pitDialog(x){
  const qs = x.pertanyaan || [], q0 = qs[0], lain = qs.length > 1 ? ` (+${qs.length - 1} pertanyaan lagi)` : '';
  const ops = q0 && q0.pilihan && q0.pilihan.length ? `<span class="popsi">${q0.pilihan.map(p => `<span>${esc(p)}</span>`).join('')}</span>` : '';
  const sub = q0 && q0.judul ? `${q0.judul}${q0.multi ? ' · boleh pilih lebih dari satu' : ''}${lain}` : (x.alat && x.alat !== 'AskUserQuestion' ? 'izin alat' : '');
  return `<div class="pit pit-dialog" data-nama="${esc(x.nama)}" title="${esc(x.nama)}: ${esc(x.teks)}&#10;(jawab di sesi itu; klik kartu = lihat riwayatnya di chat CEO)">
    <span class="jn jn-dialog">dialog</span>
    <span class="isi"><b>${esc(x.nama)}</b> <span class="w">${x.w ? jamChat(x.w) : ''}</span><span class="q">${esc(x.teks)}</span>
      ${sub ? `<span class="psub">${esc(sub)}</span>` : ''}${ops}
      <span class="pbaw">${x.buka ? `<button type="button" class="pbuka" data-sid="${esc(x.sid)}" title="Pindahkan Claude Desktop ke sesi ${esc(x.nama)}">Buka sesi</button>` : ''}<span class="pket">jawab di sesi itu</span></span></span>
    <button class="x" data-k="${esc(kunciPerlu(x))}" title="Sembunyikan sampai ada pertanyaan baru" aria-label="Sembunyikan">${IK.tutup}</button></div>`;
}
PERLU.dlg = new Set();
async function ambilPerlu(){
  try { const r = await fetch('/api/master/perlu', {cache:'no-store'}); if (r.ok){ PERLU.item = (await r.json()).item || [];
    const dlg = PERLU.item.filter(x => x.jenis === 'dialog').map(kunciPerlu);
    if (dlg.some(k => !PERLU.dlg.has(k) && !PERLU.tutup.has(k))) PERLU.ciut = false;   // dialog baru: buka lipatan supaya tidak kelewatan
    PERLU.dlg = new Set(dlg);
    const ada = new Set(PERLU.item.map(kunciPerlu)); PERLU.tutup = new Set([...PERLU.tutup].filter(k => ada.has(k)));  // buang kunci basi
    gambarPerlu(); } } catch (e) {}
}
$('perlu').addEventListener('click', async e => {
  const bk = e.target.closest('.pbuka');
  if (bk){ bk.disabled = true;
    try { await postMaster('/api/sesi/buka', {id: bk.dataset.sid}); bk.textContent = 'Dibuka di Desktop'; }
    catch (er){ bk.disabled = false; alert('Gagal membuka sesi: ' + er.message); }
    return; }
  const x = e.target.closest('.x');
  if (x){ PERLU.tutup.add(x.dataset.k); try { localStorage.setItem('kantorPerluTutup', JSON.stringify([...PERLU.tutup])); } catch (e2) {} gambarPerlu(); return; }
  if (e.target.closest('.pkep')){ PERLU.ciut = !PERLU.ciut; try { localStorage.setItem('kantorPerluCiut', PERLU.ciut ? '1' : ''); } catch (e2) {} gambarPerlu(); return; }
  const it = e.target.closest('.pit'); if (!it) return;
  if (!MCHAT.buka) bukaChat(true);
  if (!MCHAT.sesi.some(s => s.nama === it.dataset.nama)) await ambilSesi();
  MCHAT.tujuan = it.dataset.nama; MCHAT.lihat = 'riwayat'; MCHAT.riw = null;
  gambarSesi(); gambarChat(true); gambarSaran(); ambilRiwayat();
});
setInterval(ambilPerlu, 5000);   // dialog muncul/hilang dalam ~5-10 dtk

$('mSaran').addEventListener('click', e => {
  if (e.target.closest('.msr-ai')){ MCHAT.aiNyala = !MCHAT.aiNyala; try { localStorage.setItem('kantorSaranAI', MCHAT.aiNyala ? '1' : '0'); } catch (e2) {} gambarSaran(); return; }
  const b = e.target.closest('.msr'); if (!b) return;
  const ta = $('mTeks'), draf = ta.value; if (MCHAT.mengirim) return; ta.value = b.textContent; $('mForm').requestSubmit(); if (!ta.value) ta.value = draf; ta.focus(); });   /* saran langsung terkirim, draf dikembalikan */
$('mTab').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return;
  MCHAT.lihat = b.dataset.v; if (MCHAT.lihat === 'master') MCHAT.belumTab = false; else ambilRiwayat(); gambarChat(true); });
for (const id of ['mSesi', 'mSaran']) $(id).addEventListener('wheel', e => { const el = $(id);
  if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)){ el.scrollLeft += e.deltaY; e.preventDefault(); } }, {passive:false});
$('mSesi').addEventListener('click', e => {
  const bb = e.target.closest('[data-bangun]'); if (bb){ bangunin(bb.dataset.bangun); return; }   // chip sesi tidur -> bangunkan
  if (e.target.closest('.mkilat')){ MCHAT.kilat = !MCHAT.kilat; try { localStorage.setItem('kantorKilat', MCHAT.kilat ? '1' : '0'); } catch (e2) {} gambarSesi(); $('mTeks').focus(); return; }
  if (e.target.closest('.batal')){ MCHAT.tujuan = ''; MCHAT.lihat = 'master'; gambarSesi(); gambarChat(true); gambarSaran(); return; }
  const b = e.target.closest('.msc'); if (!b) return;
  MCHAT.tujuan = MCHAT.tujuan === b.dataset.nama ? '' : b.dataset.nama;
  MCHAT.lihat = MCHAT.tujuan ? 'riwayat' : 'master'; MCHAT.riw = null;  // pilih sesi = langsung lihat riwayatnya
  gambarSesi(); gambarChat(true); gambarSaran(); ambilRiwayat(); $('mTeks').focus();
});
setInterval(() => { if (MCHAT.buka) ambilSesi(); }, 10000);

// jendela Chat Master: buka/tutup (tombol Master, X), seret lewat judul, ubah ukuran (CSS resize); posisi diingat per browser
const SIMPAN_M = 'kantorMaster', panelM = $('master');
let geoM = null;  // posisi/ukuran terakhir saat TERBUKA (panel tertutup = display:none, ukurannya 0)
const simpanPanelM = () => { try {
  // offset* = ukuran tanpa transform (animasi muncul memakai scale, getBoundingClientRect ikut mengecil)
  if (MCHAT.buka && panelM.style.left && panelM.offsetWidth > 0 && innerWidth >= 200) geoM = {x: panelM.offsetLeft, y: panelM.offsetTop, w: panelM.offsetWidth, h: panelM.offsetHeight};
  localStorage.setItem(SIMPAN_M, JSON.stringify({buka: MCHAT.buka, ...(geoM || {})})); } catch (e) {} };
function jepitPanelM(){  // jaga jendela tetap di dalam layar (judul selalu bisa diraih)
  if (!MCHAT.buka || !panelM.style.left || innerWidth < 200) return;  // panel tertutup / viewport belum siap: tak terukur
  panelM.style.left = Math.max(4, Math.min(innerWidth - 80, panelM.offsetLeft)) + 'px'; panelM.style.top = Math.max(4, Math.min(innerHeight - 40, panelM.offsetTop)) + 'px';
}
function lepasJangkarM(){  // dari jangkar kanan-bawah ke left/top, supaya seret & resize bergerak wajar
  if (panelM.style.left || !panelM.offsetWidth || innerWidth < 200) return;
  Object.assign(panelM.style, {left: panelM.offsetLeft + 'px', top: panelM.offsetTop + 'px', width: panelM.offsetWidth + 'px', height: panelM.offsetHeight + 'px', right: 'auto', bottom: 'auto'});
}
function bukaChat(buka){
  MCHAT.buka = buka; panelM.classList.toggle('buka', buka); $('bMaster').classList.toggle('on', buka);
  if (buka){ lepasJangkarM(); MCHAT.belum = false; tandaBelum(); gambarChat(true); ambilChat(); ambilSesi(); jepitPanelM(); if (matchMedia('(min-width:821px)').matches) $('mTeks').focus(); }
  simpanPanelM();
}
$('bMaster').onclick = () => bukaChat(!MCHAT.buka);
$('mTutup').onclick = () => bukaChat(false);
{ let seretM = null;
  $('mJudul').addEventListener('pointerdown', e => { if (e.target.closest('button') || !matchMedia('(min-width:821px)').matches) return;
    lepasJangkarM(); seretM = {dx: e.clientX - panelM.offsetLeft, dy: e.clientY - panelM.offsetTop}; $('mJudul').setPointerCapture(e.pointerId); });
  $('mJudul').addEventListener('pointermove', e => { if (!seretM) return;
    panelM.style.left = (e.clientX - seretM.dx) + 'px'; panelM.style.top = (e.clientY - seretM.dy) + 'px'; jepitPanelM(); });
  $('mJudul').addEventListener('pointerup', () => { if (seretM){ seretM = null; simpanPanelM(); } });
  // ukuran (CSS resize di sudut kanan bawah) disimpan sesudah berubah
  // ubah ukuran lewat pegangan .mrz (arah: w / e / s / sw / se), dijepit ke ukuran min CSS dan ke layar
  let ukurM = null;
  panelM.addEventListener('pointerdown', e => { const h = e.target.closest('.mrz'); if (!h) return;
    e.preventDefault(); lepasJangkarM();
    ukurM = {a: h.dataset.a, x: e.clientX, y: e.clientY, l: panelM.offsetLeft, t: panelM.offsetTop, w: panelM.offsetWidth, h: panelM.offsetHeight};
    h.setPointerCapture(e.pointerId); document.body.classList.add('ukurPanel'); getSelection()?.removeAllRanges(); });
  panelM.addEventListener('pointermove', e => { if (!ukurM) return; const u = ukurM, dx = e.clientX - u.x, dy = e.clientY - u.y;
    const MINW = 280, MINH = 260;
    if (u.a.includes('e')) panelM.style.width = Math.max(MINW, Math.min(innerWidth - u.l - 4, u.w + dx)) + 'px';
    if (u.a.includes('s')) panelM.style.height = Math.max(MINH, Math.min(innerHeight - u.t - 4, u.h + dy)) + 'px';
    if (u.a.includes('w')){ const w = Math.max(MINW, Math.min(u.l + u.w - 4, u.w - dx)); panelM.style.width = w + 'px'; panelM.style.left = (u.l + u.w - w) + 'px'; } });
  panelM.addEventListener('pointerup', () => { if (ukurM){ ukurM = null; document.body.classList.remove('ukurPanel'); simpanPanelM(); } });
  let tUkur = 0; new ResizeObserver(() => { if (!MCHAT.buka) return; clearTimeout(tUkur); tUkur = setTimeout(simpanPanelM, 300); }).observe(panelM);
  addEventListener('resize', jepitPanelM);
}
try { const m = JSON.parse(localStorage.getItem(SIMPAN_M) || '{}');
  if (m.x != null && m.w > 0){ geoM = {x: m.x, y: m.y, w: m.w, h: m.h}; Object.assign(panelM.style, {left: m.x + 'px', top: m.y + 'px', width: m.w + 'px', height: m.h + 'px', right: 'auto', bottom: 'auto'}); }
  if (m.buka) bukaChat(true); } catch (e) {}

// ---- tata dua kolom kantor ----
// ═════ CHAT MASTER KANTOR: panel lebih lebar, kolom kiri = daftar tujuan vertikal (hanya sesi LEAD), kanan = chat ═════
// Elemen asli (#mSesi, #mTab, #mLog, .mkomposer) dipindah ke dua kolom; id & event-nya tetap, jadi logika chat tidak berubah.
// Fork tidak muncul di daftar tujuan (disaring lewat field `induk` dari server, lihat gambarSesi), tapi tetap bisa dihubungi lewat
// tombol "Kirim pesan" di panel detail pegawai.
(() => {
  const judul = $('mJudul'), badan = document.createElement('div'), kiri = document.createElement('div'), kanan = document.createElement('div');
  badan.className = 'mbadan'; kiri.className = 'mkiri'; kanan.className = 'mkanan';
  judul.after(badan); badan.append(kiri, kanan); kiri.append($('mSesi'));
  kanan.append($('mTab'), $('mLog'), document.querySelector('#master .mkomposer'));
})();
// ---- kulit jendela Windows/Teams ----
// ── jendela ala aplikasi Windows (referensi Microsoft Teams, dibuat ulang): tombol minimize / maximize / close, rel aplikasi kiri,
// kepala percakapan (avatar + nama + status). Elemen & event chat tetap; ini hanya kulit + navigasi. ──
(() => {
  const SVG = (d, w = 1.3) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const st = document.createElement('style');
  st.textContent = `#master{--ikon-teams:${uriSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M3 4h7v2H7.6v6H5.4V6H3z" fill="#fff"/><circle cx="12.2" cy="5" r="1.6" fill="#fff"/><path d="M10.6 7.6h3.2v3a1.6 1.6 0 0 1-3.2 0z" fill="#fff"/></svg>')};`
    + `--ikon-kirim:${uriSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3.5 4.2 21 12 3.5 19.8 6 12zM6 12h8" fill="none" stroke="#5b5fc7" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>')}}`;
  document.head.appendChild(st);
  const tutup = $('mTutup'), w = (cls, judul, d) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'wbtn ' + cls; b.title = judul; b.innerHTML = `<svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="1.1" fill="none"/></svg>`; return b; };
  const bMin = w('wmin', 'Minimize', 'M2 8.5h12'), bMaks = w('wmaks', 'Maximize', 'M3 3h10v10H3z');
  tutup.before(bMin, bMaks);
  bMin.addEventListener('click', e => { e.stopPropagation(); bukaChat(false); });
  bMaks.addEventListener('click', e => { e.stopPropagation(); $('master').classList.toggle('maks'); });
  // rel aplikasi kiri
  const rel = document.createElement('div'); rel.className = 'mrel';
  rel.innerHTML = `<button type="button" data-r="aktivitas" title="Aktivitas: pertanyaan yang perlu kamu jawab">${SVG('M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.6L4.8 15.5h14.4l-1.7-2.9V9A5.5 5.5 0 0 0 12 3.5zM10 18.5a2 2 0 0 0 4 0')}Aktivitas<span class="bdg"></span></button>`
    + `<button type="button" data-r="chat" class="on" title="Chat dengan CEO">${SVG('M4.5 5.5h15v10h-9l-4 3.5v-3.5h-2z')}Chat</button>`
    + `<button type="button" data-r="riwayat" title="Riwayat percakapan sesi yang dipilih">${SVG('M12 7v5l3 2M4 12a8 8 0 1 0 2.3-5.6M4 4.5v3.5h3.5')}Riwayat</button>`
    + `<button type="button" data-r="daftar" class="on" title="Tampilkan / sembunyikan daftar chat">${SVG('M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5M16 10.5a2.5 2.5 0 1 0 0-5M17.5 14.6c1.8.4 3 1.8 3.4 4.4')}Daftar</button>`;
  document.querySelector('#master .mbadan').prepend(rel);
  const tab = v => document.querySelector(`#mTab button[data-v="${v}"]`);
  rel.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const r = b.dataset.r;
    if (r === 'chat'){ const t = tab('master'); if (t) t.click(); }
    else if (r === 'riwayat'){ if (!MCHAT.tujuan){ notif('tanya', 'Riwayat', 'pilih dulu satu sesi di daftar chat'); return; } const t = tab('riwayat'); if (t) t.click(); }
    else if (r === 'daftar') $('master').classList.toggle('tanpaDaftar');
    else if (r === 'aktivitas'){ const it = document.querySelector('#perlu .pit'); if (it) it.click(); else notif('tanya', 'Aktivitas', 'tidak ada pertanyaan yang menunggu'); }
    segarkanJendela(); });
  // kepala percakapan
  const kepala = document.createElement('div'); kepala.className = 'mhead'; document.querySelector('#master .mkanan').prepend(kepala);
  function segarkanJendela(){
    rel.querySelector('[data-r=chat]').classList.toggle('on', MCHAT.lihat !== 'riwayat'); rel.querySelector('[data-r=riwayat]').classList.toggle('on', MCHAT.lihat === 'riwayat');
    rel.querySelector('[data-r=daftar]').classList.toggle('on', !$('master').classList.contains('tanpaDaftar'));
    const n = PERLU.item.filter(x => !PERLU.tutup.has(kunciPerlu(x))).length + (MCHAT.tanyaAktif != null ? 1 : 0), bd = rel.querySelector('.bdg'); bd.textContent = n || ''; bd.style.display = n ? 'block' : 'none';
    const t = MCHAT.tujuan, s = t && MCHAT.sesi.find(x => x.nama === t);
    const pres = t ? (s && s.status === 'sibuk' ? 'sibuk' : 'siap') : (MCHAT.status === 'sibuk' ? 'sibuk' : MCHAT.status === 'mati' ? 'tidur' : 'siap');
    const ket = t ? (pres === 'sibuk' ? 'Sedang kerja' : 'Tersedia') + (MCHAT.kilat ? ' · mode kilat' : ' · lewat CEO') : (MCHAT.status === 'sibuk' ? 'Sedang mengetik...' : MCHAT.status === 'mati' ? 'Tidur, bangun saat kamu kirim pesan' : 'Tersedia');
    const html = `<span class="mav2 ${t ? '' : 'cm'}${(t ? avatarUrl(t) : avatarMaster()) ? ' foto' : ''}" style="--h:${t ? hashTeks(t) % 360 : 240}">${esc(t ? inisial(t) : 'CEO')}${t ? fotoAva(t) : fotoMaster()}<i class="${pres}"></i></span><span class="mhinfo"><b>${esc(t || 'CEO')}</b><small>${esc(ket)}</small></span>`;
    if (kepala.innerHTML !== html) kepala.innerHTML = html; }
  setInterval(segarkanJendela, 800); segarkanJendela();
})();