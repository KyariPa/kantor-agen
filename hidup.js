/* ============================================================================
   KANTOR LEBIH HIDUP
   SESI :
     yang Kerja / Tanya duduk di mejanya sendiri. Yang Nunggu / Diam STANDBY di pantri atau kursi kosong Open Space, sesekali cek R. Server atau ke toilet, lalu standby lagi. Mulai kerja = langsung ke kursinya.
     Ada pesan masuk ke CEO = pengirimnya jalan ke R. CEO, lapor, lalu kembali (ke kursi kalau sedang kerja, ke tempat standby kalau menganggur). Sesi baru masuk / sesi selesai pulang lewat pintu lobi.
   FIGURAN (bukan sesi): resepsionis, FIGURAN.jumlah pegawai lalu-lalang (kemeja abu), tamu (datang -> resepsionis -> sofa -> pulang), barista mengantar kopi, satpam patroli, cleaning service mengepel keliling.
   JALAN: peta kotak 15 cm dari K.penghalang() (dinding, perabot, pot) + A* RUANG-WAKTU: rute baru dihitung terhadap rute semua orang lain, jadi tidak ada yang bertabrakan atau
     saling menunggu selamanya; kalau jalannya sedang penuh ia menunggu di tempat. Denah berubah (K.versi) = peta + semua rute dihitung ulang.
   Cerita tiap orang = fungsi generator (function*), dimajukan tiap bingkai; laju klip jalan mengikuti laju sebenarnya supaya telapak tidak selip.
   ============================================================================ */
const K = await new Promise((r) => { const cek = () => (window.KARAKTER3D && window.KANTOR ? r(window.KANTOR) : setTimeout(cek, 60)); cek(); });
const { TOKOH, main, diRumah, kerja, buatPegawai, lepas, KEMEJA, siapkanKemeja, ada } = window.KARAKTER3D, THREE = K.THREE, Y0 = 0.035;
const FIGURAN = { jumlah: 3, tamu: 2, jedaTamu: [35, 80], jedaKopi: [30, 70], jedaPatroli: [14, 30] };
const SESI = { siaga: [25, 70], pantri: 4, cek: 3, jeda: [6, 16] };   // lama standby sebelum mengecek (dtk); paling banyak sekian sesi di pantri / sedang mengecek bersamaan; jeda dari selesai kerja sampai meninggalkan meja
const LAJU = 0.95, LAJU_KLIP = { jalan: 0.915, jalan_saji: 0.915, jalan_pel: 0.915 }, JARAK = 0.56;   // m/dtk; laju klip pada timeScale 1 (diukur dari telapak yang menapak); jarak minimum antar orang
const KAMERA = Math.PI / 4;                             // menghadap kamera isometrik
const acak = (a, b) => a + Math.random() * (b - a), pilih = (daf) => daf[Math.floor(Math.random() * daf.length)];
let JAM = 0;                                            // jam simulasi: berhenti waktu tab tidak terlihat

// ---------- PETA JALAN ----------
const S = 0.15, NX = Math.round(24 / S), NZ = Math.ceil(16.5 / S), N = NX * NZ, BADAN = 0.215;   // BADAN = jarak minimum pusat badan ke penghalang
const JARAKP = new Float32Array(N), BEBAS = new Uint8Array(N), MEDAN = new Map(); let PENG = [], versiPeta = -1;
const TETANGGA = [[1, 1], [-1, 1], [NX, 1], [-NX, 1], [NX + 1, Math.SQRT2, 1, NX], [NX - 1, Math.SQRT2, -1, NX], [-NX + 1, Math.SQRT2, 1, -NX], [-NX - 1, Math.SQRT2, -1, -NX]];   // [geser, panjang, sisi1, sisi2]
const sel = (x, z) => Math.min(NX - 1, Math.max(0, Math.floor(x / S))) + NX * Math.min(NZ - 1, Math.max(0, Math.floor(z / S)));
const cx = (i) => ((i % NX) + 0.5) * S, cz = (i) => (Math.floor(i / NX) + 0.5) * S;
const keKotak = (o, x, z) => { const dx = x - o.x, dz = z - o.z, a = Math.abs(o.c * dx - o.s * dz) - o.hw, b = Math.abs(o.s * dx + o.c * dz) - o.hd; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); };   // < 0 = di dalam
function petakan() {
  PENG = K.penghalang(); versiPeta = K.versi(); MEDAN.clear(); JARAKP.fill(2);
  for (const o of PENG) { const r = 0.75, ex = Math.abs(o.c) * o.hw + Math.abs(o.s) * o.hd + r, ez = Math.abs(o.s) * o.hw + Math.abs(o.c) * o.hd + r;
    const a0 = Math.max(0, Math.floor((o.x - ex) / S)), a1 = Math.min(NX - 1, Math.floor((o.x + ex) / S)), b0 = Math.max(0, Math.floor((o.z - ez) / S)), b1 = Math.min(NZ - 1, Math.floor((o.z + ez) / S));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const i = a + NX * b, d = keKotak(o, cx(i), cz(i)); if (d < JARAKP[i]) JARAKP[i] = d; } }
  for (let i = 0; i < N; i++) if (cx(i) < 0.3 || cx(i) > 23.7 || (cz(i) > 15.7 && Math.abs(cx(i) - K.pintuMasuk.x) > 0.8)) JARAKP[i] = Math.min(JARAKP[i], 0);
  BEBAS.fill(0); const antre = [sel(12, 10.8)]; BEBAS[antre[0]] = 1;   // hanya lantai yang tersambung dengan lorong tengah
  while (antre.length) { const i = antre.pop(); for (const [d, , p, q] of TETANGGA) { const j = i + d; if (j < 0 || j >= N || BEBAS[j] || JARAKP[j] < BADAN || Math.abs((j % NX) - (i % NX)) > 1 || (p && (JARAKP[i + p] < BADAN || JARAKP[i + q] < BADAN))) continue;   // aturan sudut sama dengan A*
    BEBAS[j] = 1; antre.push(j); } }
}
const ongkos = (i) => 1 + Math.max(0, 0.5 - JARAKP[i]) * 3;   // lebih suka di tengah lorong daripada mepet perabot
class Tumpuk { constructor() { this.k = []; this.v = []; } get n() { return this.k.length; }   // antrean prioritas (min-heap)
  push(k, v) { const A = this.k, V = this.v; let i = A.length; A.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (A[p] <= k) break; A[i] = A[p]; V[i] = V[p]; i = p; } A[i] = k; V[i] = v; }
  pop() { const A = this.k, V = this.v, r = V[0], k = A.pop(), v = V.pop(), n = A.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && A[c + 1] < A[c]) c++; if (A[c] >= k) break; A[i] = A[c]; V[i] = V[c]; i = c; } A[i] = k; V[i] = v; } return r; } }
function medan(tujuan) {   // jarak berongkos dari semua sel ke tujuan = heuristik A*
  if (MEDAN.has(tujuan)) return MEDAN.get(tujuan); const D = new Float32Array(N).fill(Infinity), T = new Tumpuk(); D[tujuan] = 0; T.push(0, tujuan);
  while (T.n) { const d = T.k[0], i = T.pop(); if (d > D[i] + 1e-4) continue; for (const [g, L, a, b] of TETANGGA) { const j = i + g; if (!BEBAS[j] || (a && (!BEBAS[i + a] || !BEBAS[i + b]))) continue; const e = d + L * S * (ongkos(i) + ongkos(j)) / 2; if (e < D[j] - 1e-5) { D[j] = e; T.push(e, j); } } }
  if (MEDAN.size > 60) MEDAN.delete(MEDAN.keys().next().value); MEDAN.set(tujuan, D); return D; }
function tiapSel(x, z, r, f) { const n = Math.ceil(r / S), i0 = sel(x, z), a0 = i0 % NX, b0 = (i0 - a0) / NX;
  for (let b = Math.max(0, b0 - n); b <= Math.min(NZ - 1, b0 + n); b++) for (let a = Math.max(0, a0 - n); a <= Math.min(NX - 1, a0 + n); a++) { const i = a + NX * b; if (BEBAS[i]) { const dx = cx(i) - x, dz = cz(i) - z, L = Math.hypot(dx, dz); if (L <= r) f(i, L, dx, dz); } } }
function selDekat(x, z, maks = 1.2, syarat) { let b = -1, m = 9; tiapSel(x, z, maks, (i, L) => { if (L < m && (!syarat || syarat(i, L))) { m = L; b = i; } }); return b; }
// kursi / sofa: sel lantai tempat orang turun / naik. Dari samping atau depan, tidak melewati meja, sebisanya tidak lewat sandaran.
function selKursi(t) { let b = -1, m = 9; const fx = Math.sin(t.putar), fz = Math.cos(t.putar), lain = PENG.filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 4 && keKotak(o, t.x, t.z) > 0);
  tiapSel(t.x, t.z, 1.15, (i, L, dx, dz) => { const maju = (dx * fx + dz * fz) / L; let h = L + (maju < -0.55 ? 1 : maju < -0.2 ? 0.15 : 0); if (h >= m) return;
    for (let k = 1; k <= 6; k++) if (lain.some((o) => keKotak(o, t.x + dx * k / 6, t.z + dz * k / 6) < 0.06)) { h += 1.5; break; } if (h < m) { m = h; b = i; } }); return b; }

// ---------- ORANG + RUTE ----------
const ORANG = new Map();   // id tokoh -> { t, x, z, kursi (sedang duduk di), jalur, cerita, jenis, tempat, berikut, ... }
function orang(t) { let o = ORANG.get(t.id); if (!o || o.t !== t) { o = { id: t.id, t, x: t.wadah.position.x, z: t.wadah.position.z, jalur: null, kursi: null, cerita: null, jenis: '', tempat: null, jedaPergi: acak(...SESI.jeda), berikut: 0, bicara: 0, laju: acak(0.92, 1.08) }; ORANG.set(t.id, o); } return o; }
const ujung = (o) => (o.jalur ? o.jalur[o.jalur.length - 1] : o);
function letak(o, w) { const j = o.jalur; if (!j) return [o.x, o.z]; const e = j[j.length - 1]; if (w >= e.w) return [e.x, e.z]; let i = 1; while (j[i].w < w) i++; const a = j[i - 1], b = j[i], k = Math.max(0, Math.min(1, (w - a.w) / (b.w - a.w || 1))); return [a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k]; }
const CAP = new Int32Array(N), LANTAI = new Int32Array(N); let cap = 0;
function terhubung(a, b, lain) {   // cepat: masih ada jalan kalau yang sedang diam dianggap tembok? (kalau tidak, A* akan mencari sia-sia)
  const diam = lain.filter((l) => !l.q.jalur && !l.q.kursi).map((l) => [l.q.x, l.q.z, l.j]); cap++; let n = 0, k = 0; LANTAI[n++] = a; CAP[a] = cap;
  while (k < n) { const i = LANTAI[k++]; if (i === b) return true; for (let t = 0; t < 4; t++) { const j = i + TETANGGA[t][0]; if (!BEBAS[j] || CAP[j] === cap) continue; CAP[j] = cap; const x = cx(j), z = cz(j); if (diam.some((d) => (d[0] - x) ** 2 + (d[1] - z) ** 2 < d[2])) continue; LANTAI[n++] = j; } } return false; }
const LOMPAT = 0.5;        // dtk turun dari / naik ke kursi
// tuju = { x, z, putar, kursi, y }. Hasil: titik-titik { w, x, z, lompat } yang tidak bertabrakan dengan rute siapa pun, atau null (sedang tidak ada jalan)
function rencana(o, tuju) {
  if (o.jalur) { const p = o.jalur.find((q) => q.w > JAM); if (p && p.lompat !== undefined) return null; [o.x, o.z] = letak(o, JAM); if (!p) { o.kursi = o.sesudah; o.jalur = null; } }   // dibelokkan di tengah jalan: rute lama tetap dipakai sampai yang baru jadi
  const awal = o.kursi ? selKursi(o.kursi) : selDekat(o.x, o.z), akhir = tuju.kursi ? selKursi(tuju) : selDekat(tuju.x, tuju.z); if (awal < 0 || akhir < 0) return null;
  const D = medan(akhir); if (!isFinite(D[awal])) return null;
  const ax = cx(awal), az = cz(awal), ex = cx(akhir), ez = cz(akhir), gx = tuju.kursi ? tuju.x : ex, gz = tuju.kursi ? tuju.z : ez, lain = [];
  for (const q of ORANG.values()) { if (q === o) continue; const [px, pz] = letak(q, JAM), e = ujung(q); if (Math.hypot(e.x - gx, e.z - gz) < 0.3 || (tuju.kursi && Math.hypot(e.x - ex, e.z - ez) < 0.3)) return null;   // tujuannya sedang ditempati
    let j = Math.min(JARAK, Math.hypot(px - o.x, pz - o.z) - 0.03, Math.hypot(e.x - gx, e.z - gz) - 0.03); if (q.kursi && !q.jalur) j = Math.min(j, 0.42); lain.push({ q, j: Math.max(0.2, j) ** 2, sampai: q.jalur ? e.w : 0 }); }
  const tabrak = (x, z, w) => { for (const l of lain) { const [px, pz] = letak(l.q, w); if ((px - x) ** 2 + (pz - z) ** 2 < l.j) return true; } return false; };
  if (!terhubung(awal, akhir, lain)) return null;
  const v = LAJU * o.laju * (o.buru ? 1.35 : 1), depan = [{ w: JAM, x: o.x, z: o.z }]; let w0 = JAM; const L0 = Math.hypot(ax - o.x, az - o.z);
  if (L0 > 0.02) { const d = o.kursi ? LOMPAT : Math.max(0.05, L0 / v); let tunda = 0;
    if (o.kursi) { while (tunda < 6 && (tabrak(ax, az, JAM + tunda + d) || tabrak((ax + o.x) / 2, (az + o.z) / 2, JAM + tunda + d / 2))) tunda += 0.5; if (tunda >= 6) return null; if (tunda) depan.push({ w: JAM + tunda, x: o.x, z: o.z }); }
    w0 = JAM + tunda + d; depan.push(o.kursi ? { w: w0, x: ax, z: az, lompat: o.kursi.y || 0, turun: true } : { w: w0, x: ax, z: az }); }
  // A* (sel, waktu), ember waktu 0,2 dtk
  const T = new Tumpuk(), SUDAH = new Set(), SIMPUL = [{ i: awal, w: w0, g: 0, p: -1 }], kunci = (i, w) => i * 4096 + Math.round((w - JAM) / 0.2); T.push(D[awal], 0); let jadi = -1, n = 0; const batas = Math.max(0, ...lain.map((l) => l.sampai));
  const amanAkhir = (w) => { for (let t = w; t <= batas + 0.3; t += 0.2) if (tabrak(gx, gz, t) || (tuju.kursi && t < w + 0.6 && tabrak(ex, ez, t))) return false; return true; };
  while (T.n && n++ < 9000) { const s = T.pop(), a = SIMPUL[s], k = kunci(a.i, a.w); if (SUDAH.has(k)) continue; SUDAH.add(k); if (a.w - JAM > 90) continue;
    if (a.i === akhir && amanAkhir(a.w)) { jadi = s; break; }
    for (const [g, L, p, q] of TETANGGA) { const j = a.i + g; if (!BEBAS[j] || (p && (!BEBAS[a.i + p] || !BEBAS[a.i + q]))) continue; const w = a.w + L * S / v; if (SUDAH.has(kunci(j, w)) || tabrak(cx(j), cz(j), w)) continue; const G = a.g + L * S * (ongkos(a.i) + ongkos(j)) / 2; SIMPUL.push({ i: j, w, g: G, p: s }); T.push(G + D[j], SIMPUL.length - 1); }
    const w = a.w + 0.3; if (!tabrak(cx(a.i), cz(a.i), w)) { const G = a.g + 0.3 * v * 1.05; SIMPUL.push({ i: a.i, w, g: G, p: s }); T.push(G + D[a.i], SIMPUL.length - 1); } }   // menunggu di tempat
  HIDUP.simpulTerakhir = n; if (jadi < 0) return null;
  const r = []; for (let s = jadi; s >= 0; s = SIMPUL[s].p) r.push(SIMPUL[s]); r.reverse();
  // luruskan: potongan tanpa berhenti diganti garis lurus dengan waktu yang sama, kalau lantainya lega dan tetap tidak menabrak
  const lurus = (i, c) => { const a = r[i], b = r[c], x0 = cx(a.i), z0 = cz(a.i), dx = cx(b.i) - x0, dz = cz(b.i) - z0, L = Math.hypot(dx, dz); if (L < v * 0.8 * (b.w - a.w)) return false;
    for (let k = i; k < c; k++) if (r[k].i === r[k + 1].i) return false; const m = Math.ceil(L / 0.1);
    for (let k = 1; k < m; k++) { const f = k / m, x = x0 + dx * f, z = z0 + dz * f, q = sel(x, z); if (!BEBAS[q] || (JARAKP[q] < 0.27 && JARAKP[r[i + Math.round((c - i) * f)].i] >= 0.27) || tabrak(x, z, a.w + (b.w - a.w) * f)) return false; } return true; };
  const jalur = depan; for (let i = 0; i < r.length - 1;) { let j = i + 1; for (let c = Math.min(r.length - 1, i + 34); c > i + 1; c--) if (lurus(i, c)) { j = c; break; } jalur.push({ w: r[j].w, x: cx(r[j].i), z: cz(r[j].i) }); i = j; }
  if (tuju.kursi) jalur.push({ w: ujung({ jalur }).w + LOMPAT, x: tuju.x, z: tuju.z, lompat: tuju.y || 0, naik: true }); else if (jalur.length < 2) jalur.push({ w: JAM + 0.05, x: ax, z: az }); return jalur;
}

// ---------- TEMPAT SINGGAH ----------
const SOFA_Y = 0, SOFA_MAJU = 0.06;   // beda tinggi dudukan sofa dengan kursi kerja; maju dari titik tengah sofa
const sofa = (nama, jenis, x, z, putar, kata) => [-0.5, 0.5].map((s, i) => ({ id: nama + i, jenis, x: x + Math.cos(putar) * s + Math.sin(putar) * SOFA_MAJU, z: z - Math.sin(putar) * s + Math.cos(putar) * SOFA_MAJU, putar, kursi: true, y: SOFA_Y, kata }));
const TEMPAT = [   // pasang = tempat lawan bicaranya; lanjut = titik kedua sebelum pergi
  ...[4.3, 6.7].flatMap((x, n) => [{ id: 'pantriA' + n, pasang: 'pantriB' + n, z: 3.3, putar: Math.PI }, { id: 'pantriB' + n, pasang: 'pantriA' + n, z: 1.9, putar: 0 }].map((t) => ({ ...t, x, jenis: 'pantri', kursi: true, kata: 'Lagi duduk di pantri' }))),
  ...[5.55, 6.45].map((x, n) => ({ id: 'kopi' + n, jenis: 'pantri', x, z: 1.05, putar: KAMERA, klip: 'minum', kata: 'Lagi ngopi di pantri' })),
  ...[['l', 0], ['p', 21]].map(([s, x]) => ({ id: 'toilet' + s, jenis: 'toilet', x: x + 0.88, z: 1.15, putar: Math.PI, lanjut: { x: x + 0.82, z: 2.7, putar: -Math.PI / 2 }, lama: [4, 7], kata: 'Lagi ke toilet' })),
  ...sofa('lobiK', 'lobi', 8.0, 14.6, Math.PI / 2, 'Lagi duduk di lobi'), ...sofa('lobiN', 'lobi', 16.0, 14.6, -Math.PI / 2, 'Lagi duduk di lobi'),
  { id: 'lobiD1', pasang: 'lobiD2', jenis: 'lobi', x: 8.7, z: 12.55, putar: Math.PI / 2, klip: 'ngobrol', kata: 'Lagi di lobi' }, { id: 'lobiD2', pasang: 'lobiD1', jenis: 'lobi', x: 9.6, z: 12.55, putar: -Math.PI / 2, klip: 'ngobrol', kata: 'Lagi di lobi' },
  ...[17.75, 18.65].map((x, n) => ({ id: 'baca' + n, jenis: 'perpus', x, z: 2.9, putar: Math.PI, kursi: true, kata: 'Lagi baca di perpustakaan' })), { id: 'rak', jenis: 'perpus', x: 18.9, z: 0.95, putar: Math.PI, kata: 'Lagi cari buku' },
  { id: 'server', jenis: 'server', x: 1.5, z: 13.2, putar: -Math.PI / 2, lanjut: { x: 1.5, z: 14.0, putar: -Math.PI / 2 }, lama: [4, 7], kata: 'Lagi cek R. Server' }, { id: 'gudang', jenis: 'figuran', x: 22.6, z: 13.4, putar: Math.PI / 2, kata: '' },
  { id: 'sudut1', pasang: 'sudut2', jenis: 'sudut', x: 4.4, z: 13.6, putar: Math.PI / 2, klip: 'ngobrol', kata: 'Lagi jalan-jalan' }, { id: 'sudut2', pasang: 'sudut1', jenis: 'sudut', x: 5.3, z: 13.6, putar: -Math.PI / 2, klip: 'ngobrol', kata: 'Lagi jalan-jalan' },   // area terbuka bekas R. QA
];
const LOUNGE = K.SAYAP.flatMap((s) => { const x = (s.x[0] + s.x[1]) / 2, z = (K.SAYAP_Z[0] + K.SAYAP_Z[1]) / 2, kata = 'Lagi santai di lounge'; return [...sofa('lng' + s.sisi + 'A', 'lounge', x, z - 1.25, 0, kata), ...sofa('lng' + s.sisi + 'B', 'lounge', x, z + 1.25, Math.PI, kata)].map((t) => ({ ...t, sayap: s.x[0], pasang: t.id.slice(0, -2) + (t.id.at(-2) === 'A' ? 'B' : 'A') + (1 - +t.id.at(-1)) })); });   // sofa berhadapan
const OPEN = K.kursiOpen.map((k, n) => ({ id: 'open' + n, jenis: 'open', x: k.x, z: k.z, putar: k.putar, kursi: true, kata: 'Standby di Open Space' }));   // hanya untuk sesi yang standby
const CEO_LAPOR = [[19.25, 13.97], [18.55, 13.97], [19.95, 13.97]].map(([x, z], n) => ({ id: 'lapor' + n, x, z, putar: Math.PI }));
const ISI = new Map(), kosong = (t) => !ISI.has(t.id);   // id tempat -> orang
const tempatAda = () => { const R = K.ruang(), qa = R.some((r) => r.id === 'qa'); return [...TEMPAT.filter((t) => !(qa && t.jenis === 'sudut')), ...OPEN, ...LOUNGE.filter((t) => !R.some((r) => r.head && r.x[0] === t.sayap))]; };
const lepasTempat = (o) => { for (const [id, q] of ISI) if (q === o) ISI.delete(id); o.tempat = null; };
const pesan = (o, t) => { lepasTempat(o); ISI.set(t.id, o); o.tempat = t; };
const samaKursi = (a, b) => Math.abs(a.x - b.x) < 0.02 && Math.abs(a.z - b.z) < 0.02;
const sibuk = (o) => kerja(o.t.agen) || butuhJawab(o.t.agen);
const diPantri = (o, sesiSaja) => [...ISI.values()].filter((q) => q !== o && q.tempat && q.tempat.jenis === 'pantri' && (!sesiSaja || q.t.jenis === 'pegawai')).length;
const kursiOrang = (t, o) => [...TOKOH.values()].some((x) => x !== o.t && x.jenis === 'pegawai' && !x.pulang && samaKursi(x.rumah, t));   // kursi kerja milik sesi lain
function pilihSiaga(o) {   // pantri (dibatasi SESI.pantri) atau kursi kosong Open Space; sesi yang mejanya di Open Space lebih suka mejanya sendiri, yang lain baris belakang (wajahnya menghadap kamera)
  const daf = tempatAda(), open = daf.filter((t) => t.jenis === 'open' && kosong(t) && !kursiOrang(t, o)), pantri = diPantri(o, true) < SESI.pantri ? daf.filter((t) => t.jenis === 'pantri' && kosong(t)) : [];
  if (pantri.length && (!open.length || Math.random() < 0.5)) return pilih(pantri); if (!open.length) return null;
  const sendiri = open.find((t) => samaKursi(t, o.t.rumah)), depan = open.filter((t) => t.putar < 1); return sendiri || pilih(depan.length ? depan : open); }
const pilihCek = (o) => { if ([...ORANG.values()].filter((q) => q !== o && q.t.jenis === 'pegawai' && q.tempat && /server|toilet/.test(q.tempat.jenis)).length >= SESI.cek) return null;
  const daf = tempatAda().filter((t) => kosong(t) && (t.jenis === 'server' || t.jenis === 'toilet')), lain = daf.filter((t) => t.jenis !== o.cekLalu); return daf.length ? pilih(lain.length ? lain : daf) : null; };   // bergantian server - toilet
const untukFiguran = (o) => tempatAda().filter((t) => kosong(t) && t.jenis !== 'open' && (t.jenis !== 'pantri' || diPantri(o) < 3));   // pantri tempat standby sesi: figuran hanya kalau masih lega
const dekatOrang = (q) => { const s = selDekat(q.x, q.z, 1.3, (i, L) => L > 0.62 && JARAKP[i] >= 0.24); return s < 0 ? null : { x: cx(s), z: cz(s), putar: Math.atan2(q.x - cx(s), q.z - cz(s)) }; };   // titik berdiri di samping seseorang

// ---------- CERITA ----------
const tunggu = function* (d) { const w = JAM + d; while (JAM < w) yield; };
function* pergi(o, tuju, coba = 8) {   // jalan sampai tiba; false = tidak ada jalan
  if (tuju.kursi && o.kursi && !o.jalur && samaKursi(o.kursi, tuju)) { o.hadap = tuju.putar; return true; }   // sudah duduk di situ
  for (let n = 0; n < coba; n++) { const j = rencana(o, tuju); if (!j) { yield* tunggu(acak(0.6, 1.4)); continue; }
    o.jalur = j; o.tuju = tuju; o.sesudah = tuju.kursi ? tuju : null; o.ulang = false; while (o.jalur && !o.ulang) yield; if (!o.ulang) { o.hadap = tuju.putar; return true; } n = -1; }
  return false; }
function* singgah(o, t, lama) { pesan(o, t); o.kata = t.kata; if (!(yield* pergi(o, t))) { lepasTempat(o); return false; } o.sedia = t.klip || 'idle'; yield* tunggu(lama ?? acak(...(t.lama || [10, 24])));
  for (let n = 0; n < 3 && o.ngobrol; n++) yield* tunggu(acak(3, 6));   // sedang ngobrol: jangan langsung pergi
  if (t.lanjut && (yield* pergi(o, t.lanjut, 3))) { o.sedia = 'idle'; yield* tunggu(acak(2.5, 4)); } return true; }
function* pulangKursi(o) { if (o.kata && o.kata !== 'Baru datang') o.kata = 'Balik ke mejanya'; while (!(yield* pergi(o, { ...o.t.rumah, kursi: true }, 6))) yield* tunggu(0.5); lepasTempat(o); o.kata = ''; }
function* siaga(o, sudah) {   // standby -> cek R. Server / toilet -> standby lagi, sampai ada kerjaan. sudah = tempat yang sudah ia duduki (waktu halaman dibuka)
  o.jenis = 'siaga'; o.buru = false; for (;;) { const t = sudah || pilihSiaga(o); if (!t) { yield* pulangKursi(o); return; }
    if (!sudah) { pesan(o, t); o.kata = t.jenis === 'open' ? 'Jalan ke Open Space' : 'Jalan ke pantri'; if (!(yield* pergi(o, t))) { lepasTempat(o); yield* tunggu(1.5); continue; } }
    sudah = null; o.kata = t.jenis === 'open' ? t.kata : 'Standby di pantri'; o.sedia = t.klip || 'idle'; yield* tunggu(acak(...SESI.siaga));
    let c; while (!(c = pilihCek(o))) yield* tunggu(acak(3, 8)); o.cekLalu = c.jenis; yield* singgah(o, c); } }
function* laporCEO(o) { let t; while (!(t = CEO_LAPOR.find(kosong))) yield* tunggu(1); pesan(o, t); o.kata = 'Lagi lapor ke CEO'; o.lapor = true;
  if (yield* pergi(o, t, 6)) { o.sedia = 'ngobrol'; o.lawan = ORANG.get('ceo'); o.diCEO = true; yield* tunggu(acak(5, 7.5)); o.diCEO = false; o.lawan = null; } o.lapor = false; o.kata = ''; yield* (sibuk(o) ? pulangKursi(o) : siaga(o)); }
// RAPAT antar Head: duduk di R. Rapat selama obrolannya masih hangat (K.rapat()), lalu kembali
function* rapat(o) { let t = null; const daf = () => K.kursiRapat.map((k, n) => ({ id: 'rapat' + n, x: k.x, z: k.z, putar: k.putar, kursi: true })).find(kosong);
  for (let n = 0; n < 20 && !(t = daf()); n++) yield* tunggu(0.5); if (t) { pesan(o, t); o.kata = 'Rapat'; if (yield* pergi(o, t, 8)) { o.rapat = true; yield* tunggu(6); while (K.rapat().has(o.id)) yield; } o.rapat = false; o.sediaDuduk = null; }
  o.kata = ''; yield* (sibuk(o) ? pulangKursi(o) : siaga(o)); }
function* keluarPintu(o, beres) { o.kata = 'Pulang'; lepasTempat(o); yield* pergi(o, { ...KELUAR, putar: 0 }, 12); for (let k = 1; k > 0.05; k -= 0.07) { o.t.wadah.scale.setScalar(k); yield; } lepasTempat(o); ORANG.delete(o.id); beres(); }
// figuran
function* hidupFiguran(o) { yield* tunggu(acak(0, 6)); for (;;) { const daf = untukFiguran(o), ajak = daf.filter((t) => t.pasang && ISI.has(t.pasang) && ISI.get(t.pasang) !== o), t = ajak.length && Math.random() < 0.6 ? pilih(ajak) : pilih(daf); if (!t || !(yield* singgah(o, t, acak(9, 26)))) yield* tunggu(2); } }
function* hidupTamu(o, beres) { if (yield* pergi(o, { x: pilih([11.3, 12.0, 12.6]), z: 13.95, putar: Math.PI }, 10)) { o.sedia = 'ngobrol'; o.lawan = ORANG.get('npc-resepsionis'); yield* tunggu(acak(5, 8)); o.lawan = null; }
  const s = tempatAda().filter((t) => t.jenis === 'lobi' && t.kursi && kosong(t)); if (s.length) yield* singgah(o, pilih(s), acak(18, 40)); yield* keluarPintu(o, beres); }
function* hidupBarista(o) { const r = { ...o.t.rumah }; o.klipJalan = 'jalan_saji'; o.klipDiam = 'saji'; for (;;) { yield* tunggu(acak(...FIGURAN.jedaKopi)); const q = pilih([...ORANG.values()].filter((q) => q.kursi && !q.jalur && q.id !== 'ceo')), t = q && dekatOrang(q); if (!t) continue;
    if (yield* pergi(o, t, 3)) { o.sedia = 'saji'; o.lawan = q; yield* tunggu(acak(2.5, 4)); o.lawan = null; } while (!(yield* pergi(o, r, 5))) yield* tunggu(1); } }
function* hidupSatpam(o) { const r = { ...o.t.rumah }, titik = [[10.1, 14.95], [12, 11.0], [14.6, 12.4], [6.2, 12.6]]; for (;;) { yield* tunggu(acak(...FIGURAN.jedaPatroli)); const [x, z] = pilih(titik); if (yield* pergi(o, { x, z, putar: KAMERA }, 2)) yield* tunggu(acak(4, 9)); while (!(yield* pergi(o, r, 5))) yield* tunggu(1); } }

// cleaning service: pilih satu area, mengepel beberapa titik berdekatan di situ, lalu pindah area (toilet dan pantri lebih sering)
const legaDari = (o, x, z) => ![...tempatAda().flatMap((t) => (t.lanjut ? [t, t.lanjut] : [t])), ...CEO_LAPOR, ...[...TOKOH.values()].filter((t) => t !== o.t && t.rumah).map((t) => t.rumah), ...[...ORANG.values()].filter((q) => q !== o).map(ujung)].some((t) => Math.hypot(t.x - x, t.z - z) < 0.95);   // tidak berhenti di samping kursi / tempat singgah orang
const AREA_PEL = [[1.6, 3.0, 2], [22.4, 3.0, 2], [5.5, 2.6, 2], [5.25, 7.2, 1], [18.75, 7.4, 1], [12, 4.7, 1], [12, 10.7, 1], [10.2, 14.2, 1], [4.6, 13.4, 1], [12, 2.4, 1]].flatMap(([x, z, n]) => Array(n).fill([x, z]));
// pel menyapu busur 0,35-0,65 m di depan badan: menghadap kamera kalau kosong, kalau tidak sudut terdekat yang kosong; null = tidak ada tempat
const SAPU_PEL = [0.35, 0.5, 0.65].flatMap((r) => [-0.9, -0.45, 0, 0.45, 0.9].map((a) => [r, a]));
const hadapPel = (x, z) => { for (const g of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5, Math.PI]) { const p = KAMERA + g; if (SAPU_PEL.every(([r, a]) => JARAKP[sel(x + Math.sin(p + a) * r, z + Math.cos(p + a) * r)] >= 0.12)) return p; } return null; };
const terlihat = (x, z) => [0.35, 0.55, 0.75].every((d) => JARAKP[sel(x + d, z + d)] > 0) && Math.abs(hadapPel(x, z) - KAMERA) < 1.1;   // tidak tertutup perabot dari kamera, dan tidak membelakangi
const diPintu = (x, z) => K.ruang().some((r) => (r.pintu || []).some(([sisi, p]) => Math.hypot((sisi === 'kiri' ? r.x[0] : sisi === 'kanan' ? r.x[1] : r.x[0] + p) - x, (sisi === 'atas' ? r.z[0] : sisi === 'bawah' ? r.z[1] : r.z[0] + p) - z) < 0.85));   // jangan menutup pintu
function* hidupCleaning(o) { o.klipJalan = 'jalan_pel'; o.klipDiam = 'idle'; let lalu = null; yield* tunggu(acak(2, 6)); for (;;) { const a = pilih(AREA_PEL.filter((x) => !lalu || x[0] !== lalu[0] || x[1] !== lalu[1])); lalu = a; o.sedia = 'ngepel';
    for (let n = 0, m = 2 + Math.floor(Math.random() * 2); n < m; n++) { const x0 = a[0] + acak(-0.8, 0.8), z0 = a[1] + acak(-0.6, 0.6), cari = (syarat) => selDekat(x0, z0, 1.2, (i) => JARAKP[i] >= 0.34 && hadapPel(cx(i), cz(i)) !== null && !diPintu(cx(i), cz(i)) && syarat(cx(i), cz(i)) && legaDari(o, cx(i), cz(i)));
      const baru = (x, z) => Math.hypot(x - o.x, z - o.z) > 0.7; let s = cari((x, z) => terlihat(x, z) && baru(x, z)); if (s < 0) s = cari(baru); if (s < 0) s = cari(() => true); if (s < 0 || !(yield* pergi(o, { x: cx(s), z: cz(s), putar: hadapPel(cx(s), cz(s)) }, 2))) { yield* tunggu(2); continue; } yield* tunggu(acak(6, 11)); } } }

// ---------- PANGGILAN DARI karakter3d.js / master.js ----------
const mulai = (o, jenis, cerita) => { o.antre = { jenis, cerita }; };   // cerita baru dipakai begitu ia tidak sedang melompat dari / ke kursi
const HIDUP = { ORANG, TEMPAT, ISI, FIGURAN, SESI, rencana, tempatAda, selDekat, selKursi, jam: () => JAM, peta: () => ({ S, NX, NZ, BEBAS, JARAKP, PENG }),
  berangkat(t) { const o = orang(t); if (!o.cerita && !o.jalur) { o.kursi = { ...t.rumah }; o.x = t.rumah.x; o.z = t.rumah.z; } },   // kursinya akan pindah: ia masih duduk di kursi yang lama
  kembali(t) { const o = orang(t); if (o.jenis === 'siaga' && !o.antre && !sibuk(o)) return;   // sedang standby: kursi barunya dipakai nanti waktu kerja
    t.giat = true; t.wadah.scale.setScalar(1); mulai(o, 'kembali', pulangKursi(o)); },
  datang(t) { const p = MASUK, o = orang(t); t.wadah.position.set(p.x, Y0, p.z); t.wadah.rotation.y = Math.PI; o.x = p.x; o.z = p.z; o.kursi = null; t.giat = o.pernah = true; o.muncul = 0.02; o.kata = 'Baru datang'; mulai(o, 'datang', pulangKursi(o)); },
  pulang(t, beres) { const o = orang(t); t.giat = true; if (!o.kursi && !o.cerita) o.kursi = { ...t.rumah }; mulai(o, 'pulang', keluarPintu(o, beres)); },
  lapor(a) { const t = a && TOKOH.get(a.id); if (!t || t.pulang) return false; const o = orang(t); if (o.jenis !== 'lapor' && !(o.antre && o.antre.jenis === 'lapor')) o.mauLapor = true; return true; },
  diRapat: () => { const R = K.RUANG_RAPAT; return [...ORANG.values()].some((o) => { const p = o.t.wadah.position; return o.jenis === 'rapat' || (p.x > R.x[0] - 0.3 && p.x < R.x[1] + 0.3 && p.z < R.z[1] + 0.3); }) && K.kursiRapat.length > 0; },   // ruangnya baru hilang sesudah kosong
  mulaiKeluar(id) { const o = ORANG.get(id); if (o) o.berikut = 0; } };
window.laporKeCEO = (x) => HIDUP.lapor(x && (x.data || x));   // dipanggil master.js waktu ada pesan 'masuk' ke Chat Master

// ---------- PENGATUR ----------
const butuhJawab = (a) => { try { return PERLU.item.some((x) => !PERLU.tutup.has(kunciPerlu(x)) && x.nama === a.deskripsi); } catch (e) { return false; } };
const MASUK = { x: K.pintuMasuk.x - 0.5, z: K.pintuMasuk.z }, KELUAR = { x: K.pintuMasuk.x + 0.5, z: K.pintuMasuk.z };   // datang lewat sisi kiri pintu, pulang lewat sisi kanan
let tamuBerikut = 10, nTamu = 0, nFig = 0;
const KEMEJA_FIGURAN = KEMEJA.push('#8d97a5') - 1, KEMEJA_TAMU = ['#d9c3a0', '#6f82a8', '#b98d7a'].map((w) => KEMEJA.push(w) - 1);
[KEMEJA_FIGURAN, ...KEMEJA_TAMU].forEach((i, n) => setTimeout(() => siapkanKemeja(i), 300 * n));   // tekstur disiapkan satu-satu di awal, bukan waktu tamu muncul
function npc(id, jenis, kemeja, p) { const t = buatPegawai(id, kemeja, p, jenis), o = orang(t); t.giat = true; o.hadap = p.putar; o.jenis = 'npc'; return o; }
function atur() {
  if (versiPeta !== K.versi()) { petakan(); const daf = tempatAda(); for (const o of ORANG.values()) { if (o.jalur) { [o.x, o.z] = letak(o, JAM); o.jalur = null; o.ulang = true; } if (o.tempat && !/^(lapor|rapat)/.test(o.tempat.id) && !daf.some((t) => t.id === o.tempat.id)) lepasTempat(o); } }
  for (const [id, o] of ORANG) if (TOKOH.get(id) !== o.t) { lepasTempat(o); ORANG.delete(id); }
  for (const t of TOKOH.values()) { const o = orang(t); if (!t.giat && !o.cerita && !o.antre) { const p = t.rumah; o.x = p.x; o.z = p.z; o.kursi = t.jenis === 'pegawai' || t.jenis === 'ceo' ? p : null; } }
  if (!ada) return;
  const sesi = [...ORANG.values()].filter((o) => o.t.jenis === 'pegawai' && o.t.agen && !o.t.pulang);
  for (const o of sesi) { const s = sibuk(o), t = o.t;
    if (!o.pernah) { o.pernah = true; const q = !s && !t.giat && !o.cerita && !o.antre && pilihSiaga(o), i = q && !q.kursi ? selDekat(q.x, q.z) : 0;   // halaman baru dibuka: yang menganggur langsung sudah di tempat standby, tidak berbondong-bondong jalan
      if (q && i >= 0) { pesan(o, q); o.x = q.kursi ? q.x : cx(i); o.z = q.kursi ? q.z : cz(i); o.kursi = q.kursi ? q : null; o.hadap = q.putar; t.wadah.rotation.y = q.putar; t.giat = true; o.cerita = siaga(o, q); continue; } }
    if (o.mauLapor && !o.antre && (!o.cerita || o.jenis === 'siaga' || o.jenis === 'rapat')) { o.mauLapor = false; o.buru = false; t.giat = true; mulai(o, 'lapor', laporCEO(o)); }
    else if (o.antre) continue;
    else if (K.kursiRapat.length && K.rapat().has(o.id) && (!o.cerita || /^(siaga|kembali|datang)$/.test(o.jenis))) { t.giat = true; o.buru = false; mulai(o, 'rapat', rapat(o)); }
    else if (o.jenis === 'siaga' && s) { o.buru = true; mulai(o, 'kembali', pulangKursi(o)); }
    else if (o.jenis === 'siaga' && o.tempat && o.tempat.jenis === 'open' && kursiOrang(o.tempat, o)) mulai(o, 'siaga', siaga(o));   // kursinya jadi milik sesi yang baru datang: pindah
    else if (s) o.berikut = JAM + o.jedaPergi;
    else if (!o.cerita && JAM > o.berikut) { t.giat = true; mulai(o, 'siaga', siaga(o)); } }
  if (!TOKOH.has('npc-resepsionis')) { const o = npc('npc-resepsionis', 'resepsionis', KEMEJA_FIGURAN, K.resepsionis); o.kursi = K.resepsionis; o.sediaDuduk = 'duduk'; o.cerita = (function* () { for (;;) yield; })(); }
  while (nFig < FIGURAN.jumlah) { const t = pilih(untukFiguran(null).filter((t) => !t.kursi && !/toilet|server/.test(t.jenis))), s = t ? selDekat(t.x, t.z) : -1; if (s < 0) break;
    const o = npc('npc-figuran-' + nFig++, 'figuran', KEMEJA_FIGURAN, { x: cx(s), z: cz(s), putar: t.putar }); pesan(o, t); o.sedia = t.klip || 'idle'; o.cerita = hidupFiguran(o); }
  if (JAM > tamuBerikut && ![...ORANG.values()].some((o) => { const [x, z] = letak(o, JAM); return Math.hypot(x - MASUK.x, z - MASUK.z) < 1.2; }) && [...TOKOH.values()].filter((t) => t.jenis === 'tamu').length < FIGURAN.tamu) { tamuBerikut = JAM + acak(...FIGURAN.jedaTamu); const id = 'npc-tamu-' + nTamu++, o = npc(id, 'tamu', pilih(KEMEJA_TAMU), { ...MASUK, putar: Math.PI }); o.muncul = 0.02; o.cerita = hidupTamu(o, () => lepas(id)); }
  for (const [id, f] of [['barista', hidupBarista], ['satpam', hidupSatpam], ['cleaning', hidupCleaning]]) { const t = TOKOH.get(id); if (t && !ORANG.get(id).cerita) { const o = orang(t); t.giat = true; o.sedia = t.klipRumah; o.hadap = t.rumah.putar; o.jenis = 'npc'; o.cerita = f(o); } }
}

// ---------- GELEMBUNG NGOBROL ----------
const GAMBAR = [1, 2, 3].map((n) => { const c = document.createElement('canvas'); c.width = 128; c.height = 104; const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.strokeStyle = '#3a3f4a'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(30, 66); g.lineTo(22, 96); g.lineTo(56, 70); g.fill(); g.stroke(); g.beginPath(); g.roundRect(8, 8, 112, 64, 30); g.fill(); g.stroke(); g.fillRect(34, 62, 17, 13);
  for (let i = 0; i < 3; i++) { g.fillStyle = i < n ? '#4f52b2' : '#cfd2de'; g.beginPath(); g.arc(38 + i * 26, 40, 8.5, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }); });
const gGel = new THREE.Group(), GEL = []; gGel.name = 'Gelembung'; K.akar.add(gGel);
function gelembung() { let n = 0; for (const o of ORANG.values()) { if (!o.bicara) continue; let s = GEL[n]; if (!s) { s = new THREE.Sprite(GAMBAR[0]); s.scale.set(0.46, 0.374, 1); s.renderOrder = 20; s.raycast = () => {}; gGel.add(s); GEL.push(s); } n++;
    s.visible = true; s.material = GAMBAR[Math.floor(JAM * 2.6) % 3]; const p = o.t.wadah.position; s.position.set(p.x + 0.33, p.y + 1.3, p.z - 0.33); } for (; n < GEL.length; n++) GEL[n].visible = false; }

// ---------- TIAP BINGKAI ----------
const beda = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
function maju(o, dt) { const t = o.t, w = t.wadah, putar = (a, cepat) => { w.rotation.y += beda(w.rotation.y, a) * Math.min(1, dt * cepat); };
  let j = o.jalur, i = j ? j.findIndex((p) => p.w > JAM) : -1;
  if (o.antre && !(i > 0 && j[i].lompat !== undefined) && !o.muncul) { o.cerita = o.antre.cerita; o.jenis = o.antre.jenis; o.antre = null; o.lawan = null; o.diCEO = o.lapor = o.rapat = o.ulang = false; o.sediaDuduk = null; }
  if (o.cerita && o.cerita.next().done) { if (ORANG.get(o.id) !== o) return; o.cerita = null; o.jenis = ''; o.sedia = null; o.buru = false; o.gerak = false; o.berikut = JAM + o.jedaPergi; t.giat = false; o.kursi = t.rumah; o.x = t.rumah.x; o.z = t.rumah.z; diRumah(t); return; }   // hanya cerita sesi yang selesai: ia sudah di kursinya
  if (!t.giat) return;
  if (o.muncul) { o.muncul = Math.min(1, o.muncul + dt * 3); w.scale.setScalar(o.muncul); if (o.muncul >= 1) o.muncul = 0; }
  j = o.jalur; i = j ? j.findIndex((p) => p.w > JAM) : -1;
  if (j && i < 0) { const e = ujung(o); o.x = e.x; o.z = e.z; o.kursi = o.sesudah; o.jalur = null; }
  else if (j) { const p = j[i], a = j[Math.max(0, i - 1)], turun = j.findIndex((q) => q.turun), jalan = o.klipJalan || 'jalan'; o.gerak = true;
    if (p.lompat !== undefined) { const k = (JAM - a.w) / (p.w - a.w), h = k * k * (3 - 2 * k), [x, z] = letak(o, JAM); w.position.set(x, Y0 + p.lompat * (p.naik ? h : 1 - h) + 0.2 * Math.sin(Math.PI * k), z);
      if (k > 0.3) main(t, p.naik ? 'santai' : jalan, 1, 0.22); putar(p.naik ? o.sesudah.putar : Math.atan2(p.x - a.x, p.z - a.z), p.naik ? 11 : 9); return; }
    if (i < turun) { o.gerak = false; main(t, 'santai'); return; }   // masih duduk: menunggu jalannya kosong
    o.kursi = null; const kiri = turun >= 0 ? j[turun].w : j[0].w, kanan = ujung(o).naik ? j[j.length - 2].w : ujung(o).w, r = Math.max(0, Math.min(0.16, JAM - kiri, kanan - JAM)); let x = 0, z = 0;
    for (const k of [-1, -0.5, 0, 0.5, 1]) { const q = letak(o, JAM + k * r); x += q[0] / 5; z += q[1] / 5; }   // sudut belokan dibulatkan
    const v = dt ? Math.hypot(x - w.position.x, z - w.position.z) / dt : 0, [ax, az] = letak(o, Math.min(kanan, JAM + 0.22)); o.v = (o.v ?? v) + (v - (o.v ?? v)) * Math.min(1, dt * 8);
    if (o.v > 0.12) { if (Math.hypot(ax - x, az - z) > 0.02) putar(Math.atan2(ax - x, az - z), 9); main(t, jalan, Math.min(1.7, o.v / LAJU_KLIP[jalan])); } else main(t, o.klipDiam || 'idle');
    w.position.set(x, Y0, z); return; }
  o.gerak = false; o.v = 0; w.position.set(o.x, Y0 + (o.kursi ? o.kursi.y || 0 : 0), o.z); if (o.hadap !== undefined) putar(o.hadap, 7);
  main(t, o.kursi ? o.sediaDuduk || 'santai' : o.sedia === 'ngobrol' && !o.ngobrol ? 'idle' : o.sedia || 'idle');
}
let jedaAtur = 0;
function langkah(dt) { JAM += dt; if (JAM > jedaAtur || versiPeta !== K.versi()) { jedaAtur = JAM + 0.4; atur(); }
  const daf = [...ORANG.values()]; for (const o of daf) maju(o, dt);
  for (const o of daf) { o.ngobrol = false; o.bicara = 0; } const giliran = Math.floor(JAM / 2.4) % 2;   // siapa ngobrol dengan siapa: dua tempat berpasangan terisi, atau o.lawan
  for (const o of ORANG.values()) { if (o.gerak || o.jalur) continue; const t = o.tempat, q = o.lawan || (t && t.pasang && ISI.get(t.pasang)); if (!q || q.gerak || q.jalur || ORANG.get(q.id) !== q || (!o.lawan && q.tempat.id !== t.pasang)) continue;
    o.ngobrol = true; if (giliran === (o.lawan || t.id < t.pasang ? 0 : 1)) o.bicara = 1; else if (o.lawan && !(q.t.jenis === 'pegawai' && kerja(q.t.agen))) q.bicara = 1; }
  const R = daf.filter((o) => o.rapat && !o.jalur); if (R.length > 1) R.forEach((o, n) => { o.ngobrol = true; if (Math.floor(JAM / 2.4) % R.length === n) o.bicara = 1; o.sediaDuduk = o.bicara ? 'ngobrol_duduk' : 'santai'; });
  const ceo = ORANG.get('ceo'), rs = ORANG.get('npc-resepsionis'); if (ceo) main(ceo.t, daf.some((o) => o.diCEO) ? 'ngobrol_duduk' : 'duduk'); if (rs) { rs.ngobrol = true; rs.sediaDuduk = daf.some((o) => o.lawan === rs && o.t.jenis === 'tamu') ? 'ngobrol_duduk' : 'duduk'; /* ada tamu: berhenti mengetik, melayani */ }
  gelembung(); }
HIDUP.langkah = langkah; window.HIDUP = HIDUP;
let lalu = performance.now(); K.DETAK.push(() => { const kini = performance.now(), dt = Math.min(0.1, (kini - lalu) / 1000); lalu = kini; if (!HIDUP.jeda) langkah(dt); });
