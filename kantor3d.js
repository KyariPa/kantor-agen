/* =====================================================================================================================
   KANTOR AGEN - RUANG KANTOR 2.5D (three.js 0.160).
   GAYA 2.5D: kamera ISOMETRIK SEJATI (azimut 45°, elevasi 35,26°, ortografis, tanpa putar: hanya geser + zoom), bahan toon 3 tingkat, garis tepi
   gelap tipis di tiap benda, atap dinding lebih gelap, lantai bertekstur (keramik lorong, papan kayu Open Space), bayang lembut.
   DENAH SIMETRIS kiri-kanan (cermin di x 12), lantai 24 x 16 m, x 0..24 ke kanan, z 0..16 ke depan (z 16 = pintu masuk):
     Belakang z 0..4 : Toilet L 0-3 · Pantri 3-8 · R. Rapat 8-16 · Perpustakaan 16-21 · Toilet P 21-24            (3 · 5 · 8 · 5 · 3)
     Depan z 11,5..16: R. Server 0-2,5 · R. QA 2,5-7 · Lobi 7-17 (pintu masuk tengah x 12; ruang Tangga + Lift dihapus user) · R. CEO 17-21,5 · Gudang 21,5-24
                                                                                                                 (2,5 · 4,5 · 2,5 · 5 · 2,5 · 4,5 · 2,5)
     Tengah: Open Space x 6..18, z 5,5..10 (tempat umum: sesi tunggal). Lorong 1,5 m: z 4..5,5 · z 10..11,5 · x 4,5..6 · x 18..19,5.
     Sayap kiri x 0..4,5 dan kanan x 19,5..24, z 4..11,5: RUANG TIM DINAMIS.
   RUANG TIM DINAMIS: HEAD = sesi Lead aktif (bukan Chat Master) dengan anggota aktif (fork: Lead lain ber-induk sesi ini; subagen: sesi sama).
   Tiap head 1 ruang; diisi bergantian sayap kiri, kanan, kiri, ... (maks 3 per sayap = 6). Sayap tanpa ruang = lounge umum (sofa + meja kopi).
   Data /api/sesi tiap 3 dtk; dibangun ulang hanya kalau daftar head berubah. Dinding dari tepi ruang (dilebur, tanpa dobel/z-fight), pintu = celah.
   Mode dinding 'potong' (bawaan: dinding dalam 1,1 m, dinding belakang luar penuh, depan luar rendah) | 'penuh' (2,8 m).
   API: window.KANTOR = { adegan, kamera, ruang(), head(), aturDinding(mode), bangunRuang, cariHead, ruangTim, ... }.
   ===================================================================================================================== */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const W = 24, D = 16, T_DIND = 0.14, H_PENUH = 2.8, H_POTONG = 1.1, H_DEPAN = 0.35;
const wadah = document.getElementById('dunia');
const DETAK = [];   // fungsi animasi per bingkai (t detik)

// ---------- DENAH SIMETRIS ----------
// pintu: [sisi 'atas'|'bawah'|'kiri'|'kanan', posisi dari ujung kiri/atas sisi itu (m), lebar]
const RUANG_TETAP = [
  { id: 'toiletl', nama: 'Toilet L', x: [0, 3], z: [0, 4], lantai: '#dfeaee', pintu: [['bawah', 0.75, 0.9]] },
  { id: 'pantri', nama: 'Pantri', x: [3, 8], z: [0, 4], lantai: '#efe0c8', pintu: [['bawah', 2.5, 1.0]] },
  { id: 'perpus', nama: 'Perpustakaan', x: [16, 21], z: [0, 4], lantai: '#e0cfb2', pintu: [['bawah', 2.5, 1.0]] },
  { id: 'toiletp', nama: 'Toilet P', x: [21, 24], z: [0, 4], lantai: '#dfeaee', pintu: [['bawah', 2.25, 0.9]] },   /* pintu toilet di sisi luar (cermin): di tengah tertutup kursi ruang tim kecil */
  { id: 'server', nama: 'R. Server', x: [0, 2.5], z: [11.5, 16], lantai: '#d3d9df', pintu: [['atas', 1.15, 1.1]] },
  { id: 'lobi', nama: 'Lobi', x: [7, 17], z: [11.5, 16], lantai: '#efe9dd', pintu: [['atas', 5.0, 3.2], ['bawah', 5.0, 2.0]] },   
  { id: 'ceo', nama: 'R. CEO', x: [17, 21.5], z: [11.5, 16], lantai: '#ecdfd0', kaca: true, pintu: [['atas', 2.25, 1.0]] },
  { id: 'gudang', nama: 'Gudang', x: [21.5, 24], z: [11.5, 16], lantai: '#dcd5c6', pintu: [['atas', 1.35, 1.1]] },
];
// R. QA: DISEMBUNYIKAN, areanya jadi lorong terbuka. Muncul lagi lengkap dengan isinya kalau ada sesi TUNGGAL
// bernama QA (sesi itu duduk di sini). Saklar TAMPIL_QA: 'otomatis' | 'selalu' | 'sembunyi'.
const TAMPIL_QA = 'otomatis', RUANG_QA = { id: 'qa', nama: 'R. QA', x: [2.5, 7], z: [11.5, 16], lantai: '#dae5ef', pintu: [['atas', 2.25, 1.0]] };
const namaQA = (a) => /(^|[^a-z])qa([^a-z]|$)/i.test(a.deskripsi || '');
const sesiQA = (agen, head) => agen.some((a) => a.status !== 'selesai' && !a.master && a.peran === 'Lead' && namaQA(a) && !head.some((h) => h.id === a.id) && !agen.some((l) => a.induk && l.status !== 'selesai' && l.id === 'sesi-' + a.induk));
// R. RAPAT: DISEMBUNYIKAN, areanya terbuka ke Open Space. Muncul selama ada pesan ANTAR HEAD
// dalam RAPAT_JEDA terakhir, atau selama masih ada orang di dalamnya. Saklar TAMPIL_RAPAT: 'otomatis' | 'selalu' | 'sembunyi'.
const TAMPIL_RAPAT = 'otomatis', RAPAT_JEDA = 240, RUANG_RAPAT = { id: 'rapat', nama: 'R. Rapat', x: [8, 16], z: [0, 4], lantai: '#e7dccd', pintu: [['bawah', 4.0, 1.4]] };
let RAPAT = new Map();   // id Head -> [nama lawan bicaranya]; dibaca hidup.js + overhead.js
// Head = sesi Lead yang Lead induknya tidak aktif (bukan fork), bukan Chat Master. Pesan antarsesi tercatat di daftar tugas penerima: "[via <nama pengirim>] ...".
function cariRapat(agen, kini) {
  const hidup = agen.filter((a) => a.status !== 'selesai' && a.peran === 'Lead' && !a.master), head = hidup.filter((a) => !hidup.some((l) => l !== a && a.induk && l.id === 'sesi-' + a.induk)), out = new Map(), pesan = [];
  const nama = (a) => [a.deskripsi, a.judul_sesi].filter(Boolean).map((n) => n.trim().toLowerCase().slice(0, 40));
  for (const a of hidup) for (const t of a.tugas || []) { if (!(kini - t.mulai < RAPAT_JEDA)) continue; const m = /^\[via ([^\]]+)\]/.exec(t.teks || ''); if (m) pesan.push({ a, dari: m[1].trim().toLowerCase().slice(0, 40), kunci: Math.round(t.mulai) + m[1] }); }
  const jumlah = {}; for (const p of pesan) jumlah[p.kunci] = (jumlah[p.kunci] || 0) + 1;   // fork menyalin riwayat induknya: pesan yang sama di dua sesi bukan obrolan baru
  for (const p of pesan) { if (jumlah[p.kunci] > 1 || !head.includes(p.a)) continue; const q = head.find((h) => h !== p.a && nama(h).includes(p.dari)); if (!q) continue;
    for (const [x, y] of [[p.a, q], [q, p.a]]) { if (!out.has(x.id)) out.set(x.id, []); if (!out.get(x.id).includes(y.deskripsi)) out.get(x.id).push(y.deskripsi); } }
  return out; }
const ruangTetap = (agen = [], head = []) => [...RUANG_TETAP, ...(TAMPIL_RAPAT === 'selalu' || (TAMPIL_RAPAT === 'otomatis' && (RAPAT.size > 1 || (window.HIDUP && HIDUP.diRapat()))) ? [RUANG_RAPAT] : []),
  ...(TAMPIL_QA === 'selalu' || (TAMPIL_QA === 'otomatis' && sesiQA(agen, head)) ? [RUANG_QA] : [])];
const RESEP = { x: 12, z: 12.42, putar: 0 };   // kursi resepsionis (hidup.js mendudukkannya di sini)
const OPEN = { nama: 'Open Space', x: [6, 18], z: [5.5, 10] };
const SAYAP = [{ sisi: 'kiri', x: [0, 4.5], pintu: 'kanan' }, { sisi: 'kanan', x: [19.5, 24], pintu: 'kiri' }];
const SAYAP_Z = [4, 11.5], MAKS_PER_SAYAP = 3;
const WARNA_TIM = ['#e4e9d6', '#dbe6f0', '#f0e2d6', '#e8dcef', '#d9ece4', '#f1e6c9'];

// ---------- PANGGUNG + KAMERA ISOMETRIK SEJATI ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
wadah.appendChild(renderer.domElement);
const label = new CSS2DRenderer(); label.domElement.className = 'lapisLabel'; wadah.appendChild(label.domElement);
const adegan = new THREE.Scene();
adegan.background = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#e3e5f6'); gr.addColorStop(1, '#f5f5f5');   /* latar ala Teams: lavender pudar -> abu #f5f5f5 */ g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
const PUSAT = new THREE.Vector3(W / 2, 0, D / 2);
kamera.position.copy(PUSAT).add(new THREE.Vector3(1, 1, 1).multiplyScalar(40));   // (1,1,1) = azimut 45°, elevasi 35,26° (isometrik sejati)
kamera.lookAt(PUSAT);
const kontrol = new OrbitControls(kamera, renderer.domElement);
kontrol.target.copy(PUSAT); kontrol.enableRotate = false; kontrol.screenSpacePanning = true; kontrol.enableDamping = true; kontrol.minZoom = 0.6; kontrol.maxZoom = 4;
kontrol.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
kontrol.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
const akar = new THREE.Group(); adegan.add(akar);

// ---------- BAHAN TOON + GARIS TEPI ----------
const GRADASI = (() => { const d = new Uint8Array([90, 170, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const BAHAN = new Map();
const bahan = (warna, o = {}) => { const k = warna + JSON.stringify(o); if (!BAHAN.has(k)) BAHAN.set(k, new THREE.MeshToonMaterial(Object.assign({ color: new THREE.Color(warna), gradientMap: GRADASI }, o))); return BAHAN.get(k); };
const mGaris = new THREE.LineBasicMaterial({ color: '#3a3f4a', transparent: true, opacity: 0.55 });
const garis = (m) => { if (!m.geometry) return m; const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), mGaris); e.raycast = () => {}; m.add(e); return m; };
const kotak = (w, h, d, warna, x, y, z, induk = akar, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof warna === 'string' ? bahan(warna, o) : warna);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; induk.add(m); return garis(m); };
const silinder = (r0, r1, h, warna, x, y, z, induk = akar, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), bahan(warna));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; induk.add(m); return garis(m); };
const buang = (g) => { for (const o of [...g.children]) { o.traverse((x) => { if (x.geometry && !x.geometry.userData.bersama) x.geometry.dispose(); if (x.isCSS2DObject && x.element) x.element.remove(); }); g.remove(o); } };
const teksturKanvas = (w, h, gambar, ulang) => { const c = document.createElement('canvas'); c.width = w; c.height = h; gambar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (ulang) t.repeat.set(...ulang); t.anisotropy = 8; return t; };

// ---------- LANTAI DASAR (tetap) ----------
const gLantai = new THREE.Group(); gLantai.name = 'Lantai'; akar.add(gLantai);
kotak(W + 0.6, 0.5, D + 0.6, '#8f97a3', W / 2, -0.25, D / 2, gLantai);                      // pelat gedung (tebal, terlihat di 2.5D)
{ const tKer = teksturKanvas(128, 128, (g, w, h) => { g.fillStyle = '#f3f4f5'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9dde2'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3); }, [W * 2, D * 2]);
  const m = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, D), new THREE.MeshToonMaterial({ map: tKer, gradientMap: GRADASI })); m.position.set(W / 2, 0.01, D / 2); m.receiveShadow = true; gLantai.add(m); }   // keramik 0,5 m
{ const tKayu = teksturKanvas(256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = ['#e2c9a2', '#dcc199', '#e6cfab', '#d8bd94'][i % 4]; g.fillRect(0, i * h / 8, w, h / 8);
    g.fillStyle = 'rgba(120,90,60,.35)'; g.fillRect(0, i * h / 8, w, 2); g.fillRect(((i * 97) % 200) + 20, i * h / 8, 2, h / 8); } }, [3, 2]);
  const m = new THREE.Mesh(new THREE.BoxGeometry(OPEN.x[1] - OPEN.x[0], 0.02, OPEN.z[1] - OPEN.z[0]), new THREE.MeshToonMaterial({ map: tKayu, gradientMap: GRADASI }));
  m.position.set((OPEN.x[0] + OPEN.x[1]) / 2, 0.025, (OPEN.z[0] + OPEN.z[1]) / 2); m.receiveShadow = true; gLantai.add(m); }   // 5 mm di atas keramik

// ---------- CAHAYA ----------
adegan.add(new THREE.HemisphereLight('#ffffff', '#d6c9b4', 1.5));
const mentari = new THREE.DirectionalLight('#fff4e2', 1.7); mentari.position.set(W / 2 - 8, 24, D / 2 + 14); mentari.target.position.copy(PUSAT);
mentari.castShadow = true; mentari.shadow.mapSize.set(2048, 2048); Object.assign(mentari.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
mentari.shadow.bias = -0.0004; mentari.shadow.normalBias = 0.03; mentari.shadow.radius = 3; adegan.add(mentari, mentari.target);

// ---------- RUANG (lantai + dinding + pintu + jendela + label), dibangun ulang saat daftar head berubah ----------
const gRuang = new THREE.Group(); gRuang.name = 'Ruang'; akar.add(gRuang);
const mDinding = [bahan('#f4efe6'), bahan('#f4efe6'), bahan('#8d7f70'), bahan('#f4efe6'), bahan('#f4efe6'), bahan('#f4efe6')];   // [+x,-x,ATAS,-y,+z,-z]: atap dinding gelap (2.5D)
const mDindingLuar = [bahan('#e9e2d5'), bahan('#e9e2d5'), bahan('#7d7062'), bahan('#e9e2d5'), bahan('#e9e2d5'), bahan('#e9e2d5')];
const mKaca = new THREE.MeshToonMaterial({ color: new THREE.Color('#a9d4ee'), gradientMap: GRADASI, transparent: true, opacity: 0.35, depthWrite: false });
const mBingkai = bahan('#59636e');
const mJendela = new THREE.MeshToonMaterial({ color: '#bfe3f7', gradientMap: GRADASI, emissive: '#7fbbe2', emissiveIntensity: 0.3 });
let DIND = [], RUANG_KINI = [], VERSI = 0;   // VERSI naik tiap dinding / perabot berubah: hidup.js menghitung ulang peta jalannya
const KURSI_TIM = new Map();   // id Lead -> [{x, z, putar}] kursi ruang timnya (karakter3d.js mendudukkan sesi di sini); diisi ulang tiap bangunRuang
const KURSI_RAPAT = [];          // kursi R. Rapat, urutan isi: baris belakang dulu (wajahnya menghadap kamera); kosong kalau ruangnya disembunyikan
const KURSI_QA = [];             // kursi R. QA (kosong kalau ruangnya disembunyikan)
const KURSI_OPEN = [];          // kursi Open Space untuk sesi tanpa tim, urutan isi
const tinggiMode = (luar, mode) => (mode === 'penuh' ? H_PENUH : luar === 'belakang' ? H_PENUH : luar === 'depan' ? H_DEPAN : H_POTONG);
const lebur = (sel) => { sel = sel.slice().sort((p, q) => p[0] - q[0]); const o = []; for (const s of sel) { const t = o[o.length - 1]; if (t && s[0] <= t[1] + 1e-6) t[1] = Math.max(t[1], s[1]); else o.push(s.slice()); } return o; };
const kurangi = (sel, cel) => { let o = sel; for (const [c0, c1] of cel) { const n = []; for (const [a, b] of o) { if (c1 <= a || c0 >= b) { n.push([a, b]); continue; } if (c0 > a) n.push([a, c0]); if (c1 < b) n.push([c1, b]); } o = n; } return o.filter(([a, b]) => b - a > 0.05); };

function bangunRuang(daftar) {
  buang(gRuang); DIND = []; RUANG_KINI = daftar; KURSI_TIM.clear(); KURSI_QA.length = KURSI_RAPAT.length = 0;
  for (const r of daftar) { const m = new THREE.Mesh(new THREE.BoxGeometry(r.x[1] - r.x[0], 0.02, r.z[1] - r.z[0]), bahan(r.lantai)); m.position.set((r.x[0] + r.x[1]) / 2, 0.025, (r.z[0] + r.z[1]) / 2); m.receiveShadow = true; gRuang.add(m); }
  const GARIS = new Map(), CELAH = new Map(), KACA = new Map();
  const tambah = (peta, k, sel) => { if (!peta.has(k)) peta.set(k, []); peta.get(k).push(sel); };
  for (const r of daftar) {
    const [x0, x1] = r.x, [z0, z1] = r.z;
    const sisi = { atas: ['h:' + z0, x0, x1], bawah: ['h:' + z1, x0, x1], kiri: ['v:' + x0, z0, z1], kanan: ['v:' + x1, z0, z1] };
    for (const [nama, [k, a, b]] of Object.entries(sisi)) { tambah(GARIS, k, [a, b]); if (r.kaca && !(nama === 'kanan' && x1 === W) && !(nama === 'bawah' && z1 === D)) tambah(KACA, k, [a, b]); }
    for (const [s, pos, lebar] of r.pintu) { const [k, a] = sisi[s]; tambah(CELAH, k, [a + pos - lebar / 2, a + pos + lebar / 2]); }
  }
  for (const [k, a, b] of [['h:0', 0, W], ['h:' + D, 0, W], ['v:0', 0, D], ['v:' + W, 0, D]]) tambah(GARIS, k, [a, b]);   // dinding luar selalu ada (sayap kosong)
  for (const [k, selang] of GARIS) {
    const [arah, cs] = k.split(':'), c = +cs, bag = kurangi(lebur(selang), lebur(CELAH.get(k) || []));
    const luar = (arah === 'h' && c === 0) || (arah === 'v' && c === 0) ? 'belakang' : (arah === 'h' && c === D) || (arah === 'v' && c === W) ? 'depan' : null;
    const kacaSel = lebur(KACA.get(k) || []);
    for (const [a, b] of bag) {
      const potongKaca = kacaSel.map(([p, q]) => [Math.max(a, p), Math.min(b, q)]).filter(([p, q]) => q - p > 0.05);
      const buat = (p, q, kaca) => DIND.push({ luar, kaca, arah, c, p, q });   // bentuknya dibuat aturDinding()
      for (const [p, q] of kurangi([[a, b]], potongKaca)) buat(p, q, false);
      for (const [p, q] of potongKaca) buat(p, q, true);
    }
  }
  for (const r of daftar) if (r.head) perabotTim(r, gRuang);
  if (daftar.includes(RUANG_RAPAT)) perabotRapat(gRuang); else for (const [x, z, j] of [[8.6, 0.6, 'monstera'], [10.9, 0.5, 'karet'], [13.1, 0.5, 'karet'], [15.4, 0.6, 'monstera']]) tanaman(x, z, 1, gRuang, undefined, j);   // area terbuka bekas R. Rapat
  if (daftar.includes(RUANG_QA)) perabotQA(gRuang); else for (const [x, z] of [[2.95, 15.5], [6.55, 15.5]]) tanaman(x, z, 1, gRuang, undefined, x < 4 ? 'monstera' : 'karet');   // area terbuka bekas R. QA
  for (const s of SAYAP) if (!daftar.some((r) => r.head && r.x[0] === s.x[0])) lounge(s, gRuang);   // sayap tanpa ruang tim = lounge umum
  bangunJendela(daftar);   // sesudah perabot tim: papan tulis ikut dihitung
  aturDinding(aturDinding.mode || 'potong'); VERSI++; jadwalPapan();
}
// ---------- JENDELA dinding luar belakang + kiri ----------
// Satu ukuran, satu ambang, jarak antar titik tengah tetap (JDL.jarak). Tiap ruang ditata sendiri di tengah bidang dinding yang kosong: tidak pernah melewati sekat,
// dan bidang di balik perabot tinggi (TUTUP_JDL = setengah lebarnya, m) tanpa jendela. Dulu dibagi rata sepanjang dinding, jadi terpotong sekat + tertutup layar rapat / rak buku.
const JDL = { w: 1.0, h: 1.2, y: 1.72, jarak: 1.5, kusen: 0.06 };
const TUTUP_JDL = { kulkas: 0.38, rak_buku_besar: 2.1, rak_server: 0.33, layar_rapat: 1.1, papan_tulis: 0.8 };
const mKusen = bahan('#fbf8f1'), mAmbang = bahan('#cfc4b2');
function bangunJendela(daftar) {
  const tutup = { h: [], v: [] }, P = new THREE.Vector3(); akar.updateMatrixWorld(true);
  akar.traverse((o) => { const s = o.userData.prop && TUTUP_JDL[o.userData.prop.jenis]; if (!s) return; o.getWorldPosition(P);
    if (P.z < 0.8) tutup.h.push([P.x - s, P.x + s]); else if (P.x < 0.8) tutup.v.push([P.z - s, P.z + s]); });
  const kaca = [], kusen = [], ambang = [];
  for (const [arah, panjang, ruang] of [['h', W, daftar.filter((r) => r.z[0] === 0).map((r) => r.x)], ['v', D, daftar.filter((r) => r.x[0] === 0).map((r) => r.z)]]) {
    const batas = [...new Set([0, panjang, ...ruang.flat()])].sort((p, q) => p - q);
    const taruh = (geo, t, y, maju, ke) => { geo.translate(arah === 'v' ? -t : t, y, maju); if (arah === 'v') geo.rotateY(Math.PI / 2); ke.push(geo); };   // dinding kiri = diputar 90 derajat, menghadap +X
    for (let i = 0; i + 1 < batas.length; i++) for (const [a, b] of kurangi([[batas[i], batas[i + 1]]], lebur(tutup[arah]))) {
      const n = Math.floor((b - a + 0.2) / JDL.jarak);
      for (let k = 0; k < n; k++) { const t = (a + b) / 2 + (k - (n - 1) / 2) * JDL.jarak, { w, h, y, kusen: f } = JDL, m = T_DIND / 2;
        const g = new THREE.BoxGeometry(w - f, h - f, 0.02); taruh(g, t, y, m + 0.005, kaca);
        for (const s of [-1, 1]) { taruh(new THREE.BoxGeometry(f, h, 0.06), t + s * (w - f) / 2, y, m + 0.02, kusen); taruh(new THREE.BoxGeometry(w - 2 * f, f, 0.06), t, y + s * (h - f) / 2, m + 0.02, kusen); }
        taruh(new THREE.BoxGeometry(0.04, h - 2 * f, 0.045), t, y, m + 0.02, kusen);
        taruh(new THREE.BoxGeometry(w + 0.12, 0.05, 0.12), t, y - h / 2 - 0.025, m + 0.04, ambang); } }
  }
  for (const [nama, geo, bh] of [['Jendela', kaca, mJendela], ['KusenJendela', kusen, mKusen], ['AmbangJendela', ambang, mAmbang]]) { if (!geo.length) continue;
    const m = new THREE.Mesh(mergeGeometries(geo), bh); geo.forEach((x) => x.dispose()); m.name = nama; m.receiveShadow = nama !== 'Jendela'; gRuang.add(m); }
}
// ---------- PAPAN NAMA RUANG di dinding ----------
// Menggantikan label melayang. Dinding yang terlihat kamera = dinding belakang ruang (muka +z) dan dinding kiri (muka +x). Dinding luar 2,8 m: papan di atas jendela; sekat 1,1 m: di tepi atasnya.
// Letaknya dicari: titik yang paling tidak tertutup perabot / orang duduk dari arah kamera, sedekat mungkin dengan tengah dinding. Open Space tidak berdinding: namanya dicat di lantai.
const gPapan = new THREE.Group(); gPapan.name = 'PapanNama'; akar.add(gPapan); let papanTunggu = false;
const PAPAN = { tinggi: 0.4, atas: 2.57, bingkai: 0.035, tebal: 0.035, huruf: 0.325 }, mPapan = bahan('#6f5236'), mPapanTim = bahan('#3d3f8f');
const jadwalPapan = () => { if (!papanTunggu) { papanTunggu = true; setTimeout(() => { papanTunggu = false; susunPapan(); }, 60); } };
function teksPapan(teks, latar, warna, pad = 0.11) { const px = 400, c = document.createElement('canvas'), g = c.getContext('2d'), f = `600 ${PAPAN.huruf * px}px "Segoe UI", sans-serif`; g.font = f; const h = PAPAN.tinggi, w = g.measureText(teks).width / px + 2 * pad;
  c.width = Math.ceil(w * px); c.height = h * px; if (latar) { g.fillStyle = latar; g.fillRect(0, 0, c.width, c.height); } g.font = f; g.fillStyle = warna; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(teks, c.width / 2, c.height * 0.53);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, w, h }; }
function susunPapan() {
  for (const o of [...gPapan.children]) { gPapan.remove(o); o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material && m.material.map) { m.material.map.dispose(); m.material.dispose(); } }); }
  const halang = penghalang(true), kepala = (x, z) => ({ x, z, hw: 0.32, hd: 0.32, c: 1, s: 0, bawah: 0.7, atas: 1.58 }); for (const k of [...KURSI_TIM.values()].flat().concat(KURSI_QA, [{ x: 19.25, z: 12.55 }, RESEP])) halang.push(kepala(k.x, k.z));
  // titik (x, y, z) tertutup? susuri arah kamera isometrik: tiap meter mendatar naik 0,707 m
  const tertutup = (x, y, z) => { for (let d = 0.04; d < 3.2; d += 0.07) { const px = x + d * Math.SQRT1_2, pz = z + d * Math.SQRT1_2, py = y + d * Math.SQRT1_2; if (py > 2.9) return false;
      for (const o of halang) { if (py < (o.bawah || 0) || py > o.atas) continue; const dx = px - o.x, dz = pz - o.z; if (Math.abs(o.c * dx - o.s * dz) < o.hw && Math.abs(o.s * dx + o.c * dz) < o.hd) return true; } } return false; };
  const ruang = [...RUANG_KINI.map((r) => ({ nama: r.nama, x: r.x, z: r.z, tim: !!r.head })), ...SAYAP.filter((s) => !RUANG_KINI.some((r) => r.head && r.x[0] === s.x[0])).map((s) => ({ nama: 'Lounge', x: s.x, z: SAYAP_Z }))];
  for (const r of ruang) { const p = teksPapan(r.nama, r.tim ? '#5b5fc7' : '#fbf8f1', r.tim ? '#ffffff' : '#2f3440'), W2 = p.w + 2 * PAPAN.bingkai; let pilih = null;
    for (const d of DIND) { const h = d.arah === 'h'; if (Math.abs(d.c - (h ? r.z[0] : r.x[0])) > 0.01) continue; const [r0, r1] = h ? r.x : r.z, a = Math.max(d.p, r0 + T_DIND / 2) + 0.06, b = Math.min(d.q, r1 - T_DIND / 2) - 0.06; if (b - a < 0.5) continue;
      const luar = d.luar === 'belakang', s = Math.min(1, (b - a) / W2), th = (PAPAN.tinggi / 2 + PAPAN.bingkai) * s, tengah = (r0 + r1) / 2, muka = d.c + T_DIND / 2 + 0.01;
      for (const [y, denda] of luar ? [[PAPAN.atas, 0]] : [[H_POTONG - 0.05 - th, 1.5], [H_POTONG - 0.1 + th, 5]])   // sekat: rata di bawah tepi atas; kalau di situ tertutup orang, bagian bawahnya saja yang menempel dan papannya menjulang
      for (let t = a + W2 * s / 2; t <= b - W2 * s / 2 + 1e-6; t += 0.1) { let n = 0; for (const u of [-0.48, -0.24, 0, 0.24, 0.48]) for (const v of [-0.4, 0.4]) { const q = t + u * p.w * s, yy = y + v * p.h * s; if (h ? tertutup(q, yy, muka) : tertutup(muka, yy, q)) n++; }
        const nilai = n * 4 + (1 - s) * 22 + denda + Math.abs(t - tengah) * 0.4; if (!pilih || nilai < pilih.nilai) pilih = { nilai, n, t, y, s, h, c: d.c }; } }
    if (!pilih) continue; const g = new THREE.Group(), k = pilih; g.name = 'papan_' + r.nama; g.userData.papan = { tertutup: k.n, skala: k.s, lebar: p.w * k.s };
    const b = new THREE.Mesh(new THREE.BoxGeometry(p.w + 2 * PAPAN.bingkai, p.h + 2 * PAPAN.bingkai, PAPAN.tebal), r.tim ? mPapanTim : mPapan); b.position.z = PAPAN.tebal / 2; b.castShadow = b.receiveShadow = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), new THREE.MeshBasicMaterial({ map: p.t })); m.position.z = PAPAN.tebal + 0.004; g.add(b, m);   // MeshBasic: teks tetap terbaca di dinding yang teduh
    g.scale.set(k.s, k.s, 1); k.h ? g.position.set(k.t, k.y, k.c + T_DIND / 2) : g.position.set(k.c + T_DIND / 2, k.y, k.t); if (!k.h) g.rotation.y = Math.PI / 2; gPapan.add(g); }
  const o = teksPapan(OPEN.nama, null, '#8a6a48'), m = new THREE.Mesh(new THREE.PlaneGeometry(o.w * 1.35, o.h * 1.35), new THREE.MeshBasicMaterial({ map: o.t, transparent: true, depthWrite: false })); m.name = 'papan_' + OPEN.nama; m.rotation.set(-Math.PI / 2, 0, Math.PI / 2); m.position.set(OPEN.x[0] - 0.72, 0.026, (OPEN.z[0] + OPEN.z[1]) / 2);   /* lorong kiri: tidak tertutup meja / sekat dari arah kamera */ gPapan.add(m);
}
// Semua dinding dilebur jadi 4 mesh (badan + atap, dalam + luar) + 1 garis tepi: dulu tiap potong = 6 panggilan gambar + bayangannya, separuh beban gambar kantor. Alat ekspor GLB tetap mendapat mesh per potong.
const gDinding = new THREE.Group(); gDinding.name = 'DindingGabung'; akar.add(gDinding);
function aturDinding(mode) { aturDinding.mode = mode; buang(gDinding); const kumpul = new Map(), tepi = [];
  for (const d of DIND) { const h = d.tinggi = tinggiMode(d.luar, mode), L = d.q - d.p, v = d.arah === 'v', t = (d.p + d.q) / 2, geo = new THREE.BoxGeometry(v ? T_DIND : L, h, v ? L : T_DIND), bh = d.luar ? mDindingLuar : mDinding;
    if (d.kaca || propLepas) { const m = new THREE.Mesh(geo, d.kaca ? mKaca : bh); m.position.set(v ? d.c : t, h / 2, v ? t : d.c); m.castShadow = !d.kaca; m.receiveShadow = true; m.name = d.kaca ? 'DindingKaca' : 'Dinding'; (propLepas ? gRuang : gDinding).add(m); if (!d.kaca) garis(m); continue; }
    geo.translate(v ? d.c : t, h / 2, v ? t : d.c); tepi.push(new THREE.EdgesGeometry(geo, 28));
    for (const atap of [false, true]) { const ix = Array.from(geo.index.array), b = geo.clone(); b.clearGroups(); b.setIndex(atap ? ix.slice(12, 18) : [...ix.slice(0, 12), ...ix.slice(18)]); const k = bh[atap ? 2 : 0]; if (!kumpul.has(k)) kumpul.set(k, []); kumpul.get(k).push(b); }   // muka ke-3 BoxGeometry (+y) = atap gelap
    geo.dispose(); }
  for (const [bh, geo] of kumpul) { const m = new THREE.Mesh(mergeGeometries(geo), bh); geo.forEach((x) => x.dispose()); m.castShadow = m.receiveShadow = true; m.name = 'DindingLebur'; gDinding.add(m); }
  if (tepi.length) { const l = new THREE.LineSegments(mergeGeometries(tepi), mGaris); tepi.forEach((x) => x.dispose()); l.raycast = () => {}; gDinding.add(l); } }

// ---------- HEAD -> RUANG TIM (sayap kiri/kanan bergantian) ----------
function cariHead(agen) {
  const hidup = agen.filter((a) => a.status !== 'selesai');
  const lead = hidup.filter((a) => a.peran === 'Lead' && !a.master);
  const sid = (a) => String(a.id || '').replace(/^sesi-/, '');
  const out = [];
  for (const h of lead) {
    const fork = lead.filter((x) => x !== h && x.induk && x.induk === sid(h));
    const sub = hidup.filter((x) => x.peran !== 'Lead' && x.sesi === h.sesi);
    if (fork.length + sub.length > 0 && !(h.induk && lead.some((x) => sid(x) === h.induk))) out.push({ id: h.id, nama: h.deskripsi, anggota: fork.length + sub.length });
  }
  return out.sort((p, q) => String(p.id).localeCompare(String(q.id)));   // urutan tetap: ruang tidak bertukar tempat tiap pembaruan
}
function ruangTim(head) {
  const per = [[], []]; head.slice(0, MAKS_PER_SAYAP * 2).forEach((h, i) => per[i % 2].push(h));
  const out = [];
  per.forEach((daf, si) => { const s = SAYAP[si], n = daf.length, tinggi = (SAYAP_Z[1] - SAYAP_Z[0]) / Math.max(1, n);
    daf.forEach((h, i) => { const za = SAYAP_Z[0] + i * tinggi, nm = h.nama.length > 22 ? h.nama.slice(0, 21) + '…' : h.nama;
      out.push({ id: 'tim-' + h.id, nama: 'Tim ' + nm, head: h.id, ramai: h.anggota > 3, x: s.x, z: [za, za + tinggi], lantai: WARNA_TIM[(si + i * 2) % WARNA_TIM.length], sisi: s.sisi,
        pintu: [[s.pintu, tinggi / 2, Math.min(1.0, tinggi - 0.6)]] }); }); });
  return out;
}
let TANDA = null, HEAD = [], AGEN = [];
// denah berganti = gambar lama memudar 0,7 dtk di atas yang baru (tidak meloncat)
function pudar() { const c = document.createElement('canvas'), r = renderer.domElement; if (!r.width || document.hidden) return; renderer.render(adegan, kamera); c.width = r.width; c.height = r.height; c.getContext('2d').drawImage(r, 0, 0);
  c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;transition:opacity .7s ease'; r.after(c); requestAnimationFrame(() => requestAnimationFrame(() => { c.style.opacity = '0'; })); setTimeout(() => c.remove(), 900); }
async function segarkan() {
  try {
    const d = await (await fetch('/api/sesi', { cache: 'no-store' })).json();
    AGEN = d.agen || []; HEAD = cariHead(AGEN); RAPAT = cariRapat(AGEN, d.sekarang || Date.now() / 1000);
    const tetap = ruangTetap(AGEN, HEAD), tanda = JSON.stringify([HEAD.map((h) => [h.id, h.nama, h.anggota > 3]), tetap.slice(RUANG_TETAP.length).map((r) => r.id)]);
    if (tanda !== TANDA) { if (TANDA !== '[]') pudar(); TANDA = tanda; bangunRuang([...tetap, ...ruangTim(HEAD)]); }
  } catch (e) { if (TANDA === null) { TANDA = '[]'; bangunRuang(ruangTetap()); } }
}

// ---------- PERABOT (low-poly, ukuran nyata; lantai ruang di y 0,035) ----------
// Aturan: benda menempel lantai/meja (tidak melayang); tidak ada dua muka sebidang searah (z-fight).
const Y0 = 0.035, gPerabot = new THREE.Group(); gPerabot.name = 'Perabot'; akar.add(gPerabot);
const grup = (x, z, rot = 0, induk = gPerabot, nama = '') => { const g = new THREE.Group(); g.name = nama; g.position.set(x, Y0, z); g.rotation.y = rot; induk.add(g); return g; };
// tiap perabot diberi NAMA jenis
const KAYU = '#c9a77c', KAYU_GELAP = '#8a6a48', BIRU_KURSI = '#3d4f74', PUTIH = '#f6f6f2', ABU = '#9aa3ad', HITAM = '#2b2f36';
// PROPERTI MODEL: model/<berkas>.glb dipasang INSTANCING, satu geometri
// per bagian untuk semua titik (34 kursi = 1 panggilan gambar per bagian). Material GLB = warna rata bernama; bagian `warna` diwarnai per titik (kursi pantri oranye, dst).
// Titik = grup bernama dengan userData.prop; susunProp() mengumpulkan semuanya tiap kali denah berubah. GLB belum ada / gagal = bentuk kotak lama (cadangan).
const PROP = { meja: { berkas: 'meja_kerja', warna: 'kayu' }, kursi: { berkas: 'kursi', warna: 'kain' }, monitor: { berkas: 'monitor' }, sofa: { berkas: 'sofa', warna: 'kain' },
  meja_qa: { berkas: 'meja_qa' }, meja_rapat: { berkas: 'meja_rapat' }, meja_ceo: { berkas: 'meja_ceo' }, meja_resepsionis: { berkas: 'meja_resepsionis' } };   // 4 meja khusus
for (const n of ['rak_buku_besar', 'rak_buku_kecil', 'rak_perangkat', 'rak_gudang_besar', 'rak_gudang_kecil', 'kulkas', 'meja_bar', 'meja_bundar', 'mesin_kopi', 'meja_kopi',
  'kloset', 'sekat_toilet', 'wastafel', 'rak_server', 'papan_tulis', 'layar_rapat', 'keyboard']) PROP[n] = { berkas: n };
const gInstans = new THREE.Group(); gInstans.name = 'Instans'; akar.add(gInstans);
for (const d of Object.values(PROP)) new GLTFLoader().load(`./model/${d.berkas}.glb`, (gltf) => { const b = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.applyMatrix4(o.matrixWorld); const n = o.material.name || '', tint = n === d.warna;
    const m = n === 'layar' || n === 'grafik' || (n === 'papan' && d.berkas === 'papan_tulis') ? new THREE.MeshBasicMaterial({ color: o.material.color }) : new THREE.MeshToonMaterial({ color: tint ? '#ffffff' : o.material.color, gradientMap: GRADASI }); m.name = n;
    b.push({ geometry: o.geometry, material: m, tint }); }); d.bagian = b; jadwalProp(); }, undefined, (e) => { console.warn('properti GLB belum ada, pakai bentuk lama:', d.berkas); d.gagal = true; jadwalProp(); });
let propTunggu = false, propLepas = false;
function jadwalProp() { if (!propTunggu) { propTunggu = true; queueMicrotask(() => { propTunggu = false; susunProp(); }); } }
// bagian GLB berwarna rata (toon, tidak diwarnai per titik) dilebur jadi satu geometri berwarna titik: warna sama, panggilan gambar jauh lebih sedikit. d.bagian asli tetap untuk alat ekspor.
const mProp = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRADASI }); mProp.name = 'gabung';
function gabungBagian(d) { if (d.gabung) return d.gabung; const rata = d.bagian.filter((b) => !b.tint && b.material.isMeshToonMaterial && !b.material.map), lain = d.bagian.filter((b) => !rata.includes(b)); if (rata.length < 2) return (d.gabung = d.bagian);
  const geo = rata.map((b) => { const g = new THREE.BufferGeometry(), n = b.geometry.attributes.position.count, c = new Float32Array(n * 3), w = b.material.color; for (let i = 0; i < n; i++) c.set([w.r, w.g, w.b], i * 3);
    g.setAttribute('position', b.geometry.attributes.position); g.setAttribute('normal', b.geometry.attributes.normal); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(b.geometry.index); return g; });
  const jadi = mergeGeometries(geo); return (d.gabung = jadi ? [{ geometry: jadi, material: mProp, tint: false }, ...lain] : d.bagian); }
function susunProp() { VERSI++; jadwalPapan();
  for (const o of [...gInstans.children]) { gInstans.remove(o); o.dispose(); }   // dispose() InstancedMesh = matriks saja; geometri + bahan bersama tetap
  if (propLepas) {   // alat ekspor GLB: tiap titik diisi mesh biasa, bukan instans
    akar.traverse((o) => { const p = o.userData.prop, d = p && PROP[p.jenis]; if (!d || !d.bagian || o.children.length) return;
      for (const b of d.bagian) { const m = new THREE.Mesh(b.geometry, b.tint ? bahan(p.warna) : b.material); b.geometry.userData.bersama = true; m.rotation.y = p.putar; m.scale.set(p.sx, 1, p.sz); p.baru = (p.baru || []).concat([[o, m]]); } });
    akar.traverse((o) => { const p = o.userData.prop; if (p && p.baru) { for (const [t, m] of p.baru) t.add(m); p.baru = null; } }); return; }
  const kumpul = {}; akar.updateMatrixWorld(true);
  akar.traverse((o) => { const p = o.userData.prop; if (!p) return; const d = PROP[p.jenis];
    if (d.bagian) { (kumpul[p.jenis] = kumpul[p.jenis] || []).push(o); if (o.children.length) buang(o); } else if (d.gagal && !o.children.length) p.lama(o); });
  for (const [jenis, titik] of Object.entries(kumpul)) for (const b of gabungBagian(PROP[jenis])) {
    const im = new THREE.InstancedMesh(b.geometry, b.material, titik.length), M = new THREE.Matrix4(), S = new THREE.Matrix4(), C = new THREE.Color(); im.name = 'instans_' + jenis + '_' + b.material.name;
    titik.forEach((o, i) => { const p = o.userData.prop; im.setMatrixAt(i, M.multiplyMatrices(o.matrixWorld, S.makeScale(p.sx, 1, p.sz).multiply(new THREE.Matrix4().makeRotationY(p.putar)))); if (b.tint) im.setColorAt(i, C.set(p.warna)); });
    im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); gInstans.add(im); }
}
// penghalang jalan orang (hidup.js): persegi berputar di lantai { x, z, hw, hd, c, s, jenis } dari dinding, perabot, dan pot tanaman. Yang menggantung di atas kepala / karpet tidak dihitung.
const KOTAK_PROP = new Map();   // jenis -> Box3 lokal (gabungan semua bagian GLB)
function penghalang(semua = false) {   // semua = termasuk yang menggantung / di atas lemari (untuk papan nama)
  const out = DIND.map((d) => { const L = (d.q - d.p) / 2, t = (d.p + d.q) / 2, h = d.arah === 'h'; return { jenis: 'dinding', x: h ? t : d.c, z: h ? d.c : t, hw: h ? L : T_DIND / 2, hd: h ? T_DIND / 2 : L, c: 1, s: 0, atas: d.tinggi }; });
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(); akar.updateMatrixWorld(true);
  const tambah = (o, jenis, b, sx, sz, putar, susut) => { o.matrixWorld.decompose(P, Q, S); if (!semua && P.y + b.min.y > 1.2) return; const a = E.setFromQuaternion(Q, 'YXZ').y + putar, c = Math.cos(a), s = Math.sin(a);
    const mx = (b.min.x + b.max.x) / 2 * sx, mz = (b.min.z + b.max.z) / 2 * sz;   // putaran Y three.js: x' = c x + s z, z' = -s x + c z
    out.push({ jenis, x: P.x + c * mx + s * mz, z: P.z - s * mx + c * mz, hw: (b.max.x - b.min.x) / 2 * sx * susut, hd: (b.max.z - b.min.z) / 2 * sz * susut, c, s, bawah: P.y + b.min.y * S.y, atas: P.y + b.max.y * S.y }); };
  akar.traverse((o) => { const p = o.userData.prop;
    if (p && PROP[p.jenis].bagian) { if (!KOTAK_PROP.has(p.jenis)) { const b = new THREE.Box3(); for (const x of PROP[p.jenis].bagian) { x.geometry.computeBoundingBox(); b.union(x.geometry.boundingBox); } KOTAK_PROP.set(p.jenis, b); }
      // model diputar p.putar di dalam grup yang sudah diskalakan (sx, sz): skala berlaku pada sumbu grup
      const b = KOTAK_PROP.get(p.jenis), t = Math.abs(Math.sin(p.putar)) > 0.7; tambah(o, p.jenis, b, t ? p.sz : p.sx, t ? p.sx : p.sz, p.putar, 1); }
    else if (/^tanaman/.test(o.name) && o.children[0] && o.children[0].geometry && (semua || o.position.y < 0.5)) { const m = o.children[0]; m.geometry.computeBoundingBox(); tambah(m, 'tanaman', m.geometry.boundingBox, m.scale.x, m.scale.z, 0, 0.72); } });
  return out;
}
const titikProp = (g, jenis, lama, warna = '#ffffff', putar = 0, sx = 1, sz = 1) => { g.userData.prop = { jenis, lama, warna, putar, sx, sz }; jadwalProp(); return g; };
// meja: model meja kerja untuk ukuran sekitar 1,4 x 0,7 (laci + kaki ikut melar sedikit); meja besar punya model sendiri (jenis). putar = arah sisi pemakai (+Z model)
function meja(x, z, w, d, rot, induk, warna = KAYU, jenis = '', putar = 0) { const g = grup(x, z, rot, induk, 'meja'); const lama = (g) => mejaLama(g, w, d, warna);
  if (jenis) return titikProp(g, jenis, lama, '#ffffff', putar);
  return w <= 1.85 && d <= 0.85 ? titikProp(g, 'meja', lama, warna, 0, w / 1.4, d / 0.7) : lama(g); }
function mejaLama(g, w, d, warna) {
  kotak(w, 0.05, d, warna, 0, 0.745, 0, g); for (const s of [-1, 1]) kotak(0.05, 0.72, d - 0.08, '#7c8590', s * (w / 2 - 0.06), 0.36, 0, g); return g; }
// kursi: sandaran di +z lokal, jadi rot 0 = duduk menghadap -z
function kursi(x, z, rot, induk, warna = BIRU_KURSI) { return titikProp(grup(x, z, rot, induk, 'kursi'), 'kursi', (g) => kursiLama(g, warna), warna, Math.PI); }   // model menghadap +Z -> diputar
function kursiLama(g, warna) {
  silinder(0.24, 0.26, 0.04, HITAM, 0, 0.02, 0, g, 10); silinder(0.03, 0.03, 0.38, '#6b7280', 0, 0.23, 0, g, 8);
  kotak(0.46, 0.08, 0.44, warna, 0, 0.46, 0, g); kotak(0.44, 0.5, 0.07, warna, 0, 0.75, 0.2, g); return g; }
function monitor(x, z, rot, induk, ymeja = 0.77) { const g = grup(x, z, rot, induk, 'monitor'); g.position.y = Y0 + ymeja;   /* permukaan meja = Y0 + 0,77; dulu tanpa Y0 -> alas tenggelam 3,5 cm */ return titikProp(g, 'monitor', monitorLama); }
// keyboard: pusatnya 42 cm di depan pusat kursi = tepat di bawah tangan klip `duduk`; +z lokal = sisi pemakai. Tebal 1,8 cm (telapak terendah 2 cm di atas meja)
// meja yang orangnya menghadap kamera: monitor di SAMPING orangnya, layar diserongkan ke dia. Kalau lurus di depannya, dari kamera hanya punggung monitor yang terlihat.
// jarak dari pusat kursi (m) + putaran; arah layar (sin, cos) = (0,94, -0,34): menghadap orangnya dan sekaligus terlihat dari kamera
const MON_SAMPING = { x: 0.54, z: 0.47, putar: 1.92 };
function keyboard(x, z, rot, induk, ymeja = 0.77) { const g = grup(x, z, rot, induk, 'keyboard'); g.position.y = Y0 + ymeja; return titikProp(g, 'keyboard', (g) => kotak(0.42, 0.018, 0.146, '#3a4048', 0, 0.009, 0, g)); }
function monitorLama(g) {
  kotak(0.2, 0.02, 0.13, HITAM, 0, 0.01, 0, g); kotak(0.04, 0.2, 0.04, HITAM, 0, 0.12, 0, g);
  kotak(0.6, 0.38, 0.04, HITAM, 0, 0.39, 0.02, g); const l = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.32), new THREE.MeshBasicMaterial({ color: '#5fb2f0' })); l.position.set(0, 0.39, 0.045); g.add(l); return g; }
// TANAMAN (model/*.glb, Tripo): karet kebo + 4 jenis.
// Tiap jenis SATU geometri + bahan toon untuk semua titiknya, tanpa garis tepi segi (di daun jadi coretan). Depan model +Z diputar 45 derajat = menghadap
// kamera isometrik, +-20 derajat supaya tidak kembar. lantai: true = kalau GLB jenis itu tidak ada, karet kebo menggantikan (lalu tanaman low-poly lama);
// tanaman rak/meja tanpa GLB = tidak ditampilkan. Titik nol model = tengah dasar pot; sirih gading: sulur menjuntai di DEPAN pot (+Z), jadi potnya di tepi rak.
const TANAMAN = { karet: { berkas: 'karet_kebo', lantai: true }, monstera: { berkas: 'monstera', lantai: true }, lidah: { berkas: 'lidah_mertua', lantai: true },
  sirih: { berkas: 'sirih_gading' }, kaktus: { berkas: 'kaktus_mini' } };
const pemuatGLB = new GLTFLoader();
for (const [jenis, d] of Object.entries(TANAMAN)) d.model = new Promise((ok) => pemuatGLB.load(`./model/${d.berkas}.glb`, (gltf) => { let m = null;
  gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh && !m) { o.geometry.applyMatrix4(o.matrixWorld); o.geometry.userData.bersama = true;
    m = { geometry: o.geometry, material: new THREE.MeshToonMaterial({ map: o.material.map, gradientMap: GRADASI, side: o.material.side }) }; } });
  ok(m); }, undefined, (e) => { console.warn('tanaman GLB gagal dimuat:', jenis, e && e.message); ok(null); }));
// y = tinggi alas di atas lantai ruang (0 = lantai; meja 0,77; rak = tingginya)
function tanaman(x, z, s = 1, induk = gPerabot, arah, jenis = 'karet', y = 0) {
  const g = grup(x, z, 0, induk, jenis === 'karet' ? 'tanaman' : 'tanaman_' + jenis), d = TANAMAN[jenis]; g.position.y += y;
  d.model.then((m) => m || (d.lantai ? TANAMAN.karet.model : null)).then((m) => {
    if (!m) return d.lantai ? tanamanLama(g, s) : null;
    const o = new THREE.Mesh(m.geometry, m.material); o.castShadow = o.receiveShadow = true; o.scale.setScalar(s);
    o.rotation.y = arah ?? Math.PI / 4 + Math.sin(g.position.x * 12.9 + g.position.z * 78.2) * 0.35; g.add(o); });
  return g; }
function tanamanLama(g, s) {
  silinder(0.18 * s, 0.14 * s, 0.36 * s, '#c97b4b', 0, 0.18 * s, 0, g, 10);
  const daun = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34 * s, 0), bahan('#5c9a4c', { flatShading: true })); daun.position.y = 0.62 * s; daun.castShadow = true; g.add(garis(daun));
  const d2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 * s, 0), bahan('#78b85e', { flatShading: true })); d2.position.set(0.12 * s, 0.88 * s, 0.05 * s); d2.castShadow = true; g.add(garis(d2)); return g; }
function rak(x, z, w, d, h, rot, induk, isi = 'buku', jenis = '') { const g = grup(x, z, rot, induk, 'rak_' + isi), lama = (g) => rakLama(g, w, d, h, isi); return jenis ? titikProp(g, jenis, lama) : lama(g); }
function rakLama(g, w, d, h, isi) { const n = Math.max(2, Math.round(h / 0.45));
  for (const s of [-1, 1]) kotak(0.05, h, d, KAYU_GELAP, s * (w / 2 - 0.025), h / 2, 0, g);
  kotak(w, 0.05, d, KAYU_GELAP, 0, h - 0.025, 0, g); kotak(w - 0.1, h - 0.05, 0.02, '#a08364', 0, (h - 0.05) / 2, -d / 2 + 0.01, g);
  const WARNA = ['#c0504d', '#4f81bd', '#9bbb59', '#f2c14e', '#8064a2', '#e07b39'];
  for (let i = 0; i < n; i++) { const y = 0.06 + i * (h - 0.12) / n; kotak(w - 0.1, 0.03, d - 0.02, KAYU_GELAP, 0, y, 0.005, g);
    if (isi === 'buku') { let xx = -w / 2 + 0.09, k = i * 3; while (xx < w / 2 - 0.14) { const bw = 0.05 + ((k * 37) % 5) * 0.012, bh = 0.22 + ((k * 13) % 4) * 0.03;
      kotak(bw, bh, d * 0.7, WARNA[k % WARNA.length], xx + bw / 2, y + 0.015 + bh / 2, 0, g); xx += bw + 0.01; k++; } }
    else if (isi === 'kardus') { for (let j = 0; j < Math.floor((w - 0.1) / 0.42); j++) kotak(0.36, 0.26, d * 0.8, '#c8a06a', -w / 2 + 0.26 + j * 0.42, y + 0.145, 0, g); }
    else if (isi === 'perangkat') { for (let j = 0; j < Math.floor((w - 0.1) / 0.3); j++) kotak(0.16, 0.24, 0.03, j % 2 ? HITAM : '#5b6470', -w / 2 + 0.2 + j * 0.3, y + 0.135, 0, g); } }
  return g; }
function sofa(x, z, w, rot, induk, warna = '#6c8fb8') { return titikProp(grup(x, z, rot, induk, 'sofa'), 'sofa', (g) => sofaLama(g, w, warna), warna, 0, w / 2.2); }
function sofaLama(g, w, warna) {
  kotak(w, 0.4, 0.8, warna, 0, 0.2, 0, g); kotak(w, 0.45, 0.2, warna, 0, 0.625, -0.3, g);
  for (const s of [-1, 1]) kotak(0.18, 0.56, 0.8, warna, s * (w / 2 - 0.09), 0.28, 0.001, g); return g; }
function papanTulis(x, z, rot, induk) { return titikProp(grup(x, z, rot, induk, 'papan_tulis'), 'papan_tulis', papanTulisLama); }
function papanTulisLama(g) {
  for (const s of [-1, 1]) kotak(0.05, 1.6, 0.05, ABU, s * 0.8, 0.8, 0, g);
  kotak(1.6, 0.95, 0.05, '#e9edf1', 0, 1.25, 0, g); const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshBasicMaterial({ color: PUTIH })); p.position.set(0, 1.25, 0.029); g.add(p);
  for (const [w, x, y, c] of [[0.5, -0.3, 1.4, '#3b7ddd'], [0.35, -0.35, 1.25, '#d8403a'], [0.6, -0.2, 1.1, '#3b7ddd']]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.025), new THREE.MeshBasicMaterial({ color: c })); s.position.set(x, y, 0.033); g.add(s); }
  return g; }
// toilet: 2 kloset + sekat menempel dinding belakang (titik nol model = sisi belakangnya), wastafel di dinding kiri. Dulu wastafel di tengah dinding depan = persis menghalangi pintu.
function toiletBilik(x0, x1) { const tengah = (x0 + x1) / 2, B = 0.075;
  for (const s of [-0.62, 0.62]) titikProp(grup(tengah + s, B, 0, gPerabot, 'kloset'), 'kloset', (g) => { silinder(0.2, 0.17, 0.4, PUTIH, 0, 0.2, 0.43, g, 12); kotak(0.38, 0.36, 0.15, PUTIH, 0, 0.56, 0.085, g); });
  titikProp(grup(tengah, B, 0, gPerabot, 'sekat_toilet'), 'sekat_toilet', (g) => { kotak(0.05, 1.8, 1.4, '#b7c9d6', 0, 0.9, 0.7, g); });
  titikProp(grup(x0 + B, 2.7, Math.PI / 2, gPerabot, 'wastafel'), 'wastafel', (g) => { kotak(1.0, 0.86, 0.45, PUTIH, 0, 0.43, 0.225, g); silinder(0.025, 0.025, 0.15, ABU, 0, 0.935, 0.1, g, 8); }); }

// --- Open Space: 12 meja (3 baris x 4, simetris di x 12), monitor menghadap kursi (kursi di +z) ---
for (const zz of [6.35, 7.75, 9.15]) for (const xx of [7.5, 10.5, 13.5, 16.5]) {
  const b = zz === 6.35 ? -1 : 1, r = b < 0 ? Math.PI : 0;   // baris belakang (diisi sesi lebih dulu) diputar 180 derajat supaya wajahnya menghadap kamera
  meja(xx, zz, 1.4, 0.7, r); b < 0 ? monitor(xx + 0.15 - MON_SAMPING.x, zz - 0.6 + MON_SAMPING.z, MON_SAMPING.putar) : monitor(xx, zz - 0.15, 0); keyboard(xx - 0.15 * b, zz + 0.18 * b, r); kursi(xx - 0.15 * b, zz + 0.6 * b, r); KURSI_OPEN.push({ x: xx - 0.15 * b, z: zz + 0.6 * b, putar: r + Math.PI }); }   // kursi digeser ke ruang kaki, di kiri laci
for (const [x, z] of [[6.45, 5.95], [17.55, 5.95], [6.45, 9.6], [17.55, 9.6]]) tanaman(x, z, 1.05);
for (const [x, z] of [[8.02, 6.42], [12.98, 7.82], [11.02, 9.22]]) tanaman(x, z, 1, gPerabot, undefined, 'kaktus', 0.77);   // kaktus mini di sudut meja kerja
// --- Toilet L 0-3 dan Toilet P 21-24 (cermin) ---
toiletBilik(0, 3); toiletBilik(21, 24);
// --- Pantri 3-8: meja bar di dinding belakang, mesin kopi, kulkas, 2 meja bundar ---
titikProp(grup(5.2, 0.4, 0, gPerabot, 'meja_bar'), 'meja_bar', (b) => { kotak(3.6, 0.9, 0.6, '#d9d2c4', 0, 0.45, 0, b); kotak(3.64, 0.05, 0.64, KAYU_GELAP, 0, 0.925, 0, b); });
{ const k = grup(4.0, 0.45, 0, gPerabot, 'mesin_kopi'); k.position.y = Y0 + 0.95; titikProp(k, 'mesin_kopi', (k) => { kotak(0.36, 0.42, 0.32, HITAM, 0, 0.21, 0, k); const l = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.06), new THREE.MeshBasicMaterial({ color: '#ff6a3d' })); l.position.set(0.08, 0.3, 0.165); k.add(l); }); }
titikProp(grup(7.5, 0.45, 0, gPerabot, 'kulkas'), 'kulkas', (g) => { kotak(0.75, 1.8, 0.7, '#e8ecef', 0, 0.9, 0, g); }); tanaman(7.5, 0.65, 1, gPerabot, 0, 'sirih', 1.8);   // sirih gading di tepi depan atas kulkas
for (const x of [4.3, 6.7]) { titikProp(grup(x, 2.6, 0, gPerabot, 'meja_bundar'), 'meja_bundar', (g) => { silinder(0.45, 0.45, 0.05, KAYU, 0, 0.745, 0, g); silinder(0.05, 0.05, 0.72, ABU, 0, 0.36, 0, g, 8); }); kursi(x, 3.3, 0, gPerabot, '#c98d4a'); kursi(x, 1.9, Math.PI, gPerabot, '#c98d4a'); }
// --- Perpustakaan 16-21: rak dinding belakang + kanan, meja baca ---
rak(18.4, 0.27, 4.2, 0.36, 2.0, 0, gPerabot, 'buku', 'rak_buku_besar'); rak(20.75, 2.3, 2.6, 0.36, 1.8, -Math.PI / 2, gPerabot, 'buku', 'rak_buku_kecil'); meja(18.2, 2.2, 1.8, 0.8, 0, gPerabot, KAYU); kursi(17.75, 2.9, 0, gPerabot, '#8a6a48'); kursi(18.65, 2.9, 0, gPerabot, '#8a6a48');   // 30 cm mundur dari pintu: dulu kursi menutup jalan masuk
for (const x of [17.0, 19.8]) tanaman(x, 0.3, 1, gPerabot, 0, 'sirih', 2.0);   // di atas rak buku belakang, sulur turun di depan rak
// --- R. Server 0-2,5 (depan kiri): 2 rak + LED berkedip ---
const LED = [];
for (const zz of [13.2, 14.0]) { const g = grup(0.56, zz, Math.PI / 2, gPerabot, 'rak_server');   // muka +Z menghadap ruangan (dan kamera); dulu membelakangi, LED tidak pernah terlihat
  titikProp(g, 'rak_server', (g) => { kotak(0.65, 2.0, 0.9, '#1f2630', 0, 1.0, 0, g); });
  const gl = grup(0.56, zz, Math.PI / 2, gPerabot, 'led_server'); for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.035), new THREE.MeshBasicMaterial({ color: '#3ddc84' })); l.position.set(-0.2 + (i % 2) * 0.12, 0.45 + i * 0.19, 0.456); gl.add(l); LED.push(l); } }
DETAK.push((t) => LED.forEach((l, i) => { l.visible = Math.sin(t * (3 + (i % 5)) + i * 1.7) > -0.3; }));
// --- Lobi 9,5-14,5: meja resepsionis menghadap pintu masuk, dinding logo, sofa tunggu, tanaman ---
titikProp(grup(12, 13.1, 0, gPerabot, 'meja_resepsionis'), 'meja_resepsionis', (g) => { kotak(3.0, 0.9, 0.3, '#e7e2d8', 0, 0.45, 0.2, g); kotak(3.1, 0.05, 0.4, KAYU, 0, 0.925, 0.2, g); kotak(2.98, 0.05, 0.45, KAYU, 0, 0.745, -0.175, g); }); monitor(RESEP.x - MON_SAMPING.x, RESEP.z + MON_SAMPING.z, MON_SAMPING.putar); keyboard(RESEP.x, RESEP.z + 0.42, Math.PI); kursi(RESEP.x, RESEP.z, Math.PI, gPerabot, HITAM);   // konter dua tingkat: meja kerja dalam 0,77 m, ambang tamu 0,95 m
sofa(8.0, 14.6, 2.2, Math.PI / 2, gPerabot); mejaKopi(9.0, 14.6, Math.PI / 2); sofa(16.0, 14.6, 2.2, -Math.PI / 2, gPerabot); mejaKopi(15.0, 14.6, Math.PI / 2);
for (const [x, z] of [[10.9, 15.55], [13.1, 15.55]]) tanaman(x, z, 1.05);
for (const [x, z] of [[7.62, 12.12], [16.38, 12.12]]) tanaman(x, z, 1, gPerabot, undefined, 'monstera');
for (const x of [7.335, 16.665]) tanaman(x, 15.55, 1.1, gPerabot, Math.PI / 2, 'lidah');   // celah 0,5 m di belakang sofa lobi: tegak ramping, sisi tipis melintang
tanaman(13.2, 13.3, 1, gPerabot, undefined, 'kaktus', 0.95);   // meja resepsionis
// --- R. CEO 17-21,5 (kaca): karpet, meja besar, sofa, tanaman ---
kotak(3.2, 0.012, 2.3, '#b58a6a', 19.25, Y0 + 0.006, 14.2); /* meja + kursi maju 25 cm: ada jalan dari pintu ke depan meja, di belakang kursi CEO */ meja(19.25, 13.25, 2.2, 0.9, 0, gPerabot, KAYU_GELAP, 'meja_ceo', Math.PI); keyboard(19.25, 12.97, Math.PI); monitor(19.25 - MON_SAMPING.x - 0.06, 12.55 + MON_SAMPING.z + 0.08, MON_SAMPING.putar);   /* di samping + diserongkan ke CEO: wajahnya tidak tertutup dari kamera */ kursi(19.25, 12.55, Math.PI, gPerabot, HITAM);
sofa(19.25, 15.3, 2.0, Math.PI, gPerabot, '#8a6a8a'); mejaKopi(19.25, 14.45, 0, gPerabot, 1.0, 0.4, 0.55); tanaman(17.5, 15.5, 1.0); tanaman(20.88, 12.12, 1.05, gPerabot, undefined, 'monstera'); tanaman(20.12, 13.45, 1, gPerabot, undefined, 'kaktus', 0.77);
// --- Gudang 21,5-24 (depan kanan): rak kardus ---
rak(23.6, 13.48, 3.6, 0.5, 1.8, -Math.PI / 2, gPerabot, 'kardus', 'rak_gudang_besar'); rak(22.75, 15.6, 2.2, 0.5, 1.8, Math.PI, gPerabot, 'kardus', 'rak_gudang_kecil');   // dulu saling menembus 25 cm di sudut
// --- tanaman sudut lorong (simetris) ---
for (const [x, z] of [[4.92, 4.42], [19.08, 4.42], [5.85, 11.2], [18.15, 11.2]]) tanaman(x, z, 1.1, gPerabot, undefined, 'lidah');   // baris depan digeser dari pintu R. QA / R. CEO: dulu pot menutup jalannya

function mejaKopi(x, z, rot, induk = gPerabot, w = 1.0, h = 0.38, d = 0.6) { return titikProp(grup(x, z, rot, induk, 'meja_kopi'), 'meja_kopi', (g) => { kotak(w, h, d, KAYU, 0, h / 2, 0, g); }); }
// ruang tim dinamis: papan tulis di dinding luar sayap + meja/monitor/kursi sebanyak muat
function perabotTim(r, induk) {
  const [x0, x1] = r.x, [z0, z1] = r.z, tinggi = z1 - z0, kiri = r.sisi === 'kiri', dinding = kiri ? x0 + 0.14 : x1 - 0.14;
  papanTulis(dinding, tinggi > 5 ? (z0 + z1) / 2 : z0 + 1.0, kiri ? Math.PI / 2 : -Math.PI / 2, induk);   // ruang kecil: papan di samping, sisanya untuk jendela
  // ruang kecil (2-3 tim per sayap): dua meja dirapatkan + sandaran baris belakang dekat dinding, supaya ada jalan 0,8 m di kiri-kanan dan 0,7 m antar baris (orang bisa keluar dari kursinya)
  const besar = tinggi > 5, xs = besar && !r.ramai ? (kiri ? [1.9, 3.4] : [20.6, 22.1]) : kiri ? [1.75, 2.99] : [21.01, 22.25], zs = besar ? (r.ramai ? [1.6, 3.75, 5.9].map((v) => z0 + v) : [z0 + tinggi * 0.3, z0 + tinggi * 0.68]) : tinggi > 3 ? [z0 + 1.15, z0 + 2.9] : [z0 + 1.45];
  const n = besar && r.ramai ? 6 : tinggi > 3 ? 4 : 2; let k = 0;   // lebih dari 4 orang di ruang besar = 3 baris
  const duduk = []; KURSI_TIM.set(r.head, duduk);   // menghadap kamera (wajah terlihat): kursi di sisi -z meja
  for (const zz of zs) for (const xx of xs) { if (k++ >= n) break; meja(xx, zz, 1.2, 0.65, Math.PI, induk); monitor(xx + 0.13 - MON_SAMPING.x, zz - 0.6 + MON_SAMPING.z, MON_SAMPING.putar, induk); keyboard(xx + 0.13, zz - 0.18, Math.PI, induk); kursi(xx + 0.13, zz - 0.6, Math.PI, induk); duduk.push({ x: xx + 0.13, z: zz - 0.6, putar: 0 }); }
  besar ? tanaman(kiri ? x1 - 0.38 : x0 + 0.38, z0 + 0.4, 1, induk, undefined, 'lidah') : null;   // ruang kecil tanpa pot: di sudut mana pun ia menutup jalan ke pintu ruang, R. Server, atau Gudang
}
// R. Rapat 8-16: meja panjang (sumbu x) 8 kursi + layar di dinding belakang tengah (hanya dibangun waktu ruangnya tampil)
function perabotRapat(induk) {
  meja(12, 2.1, 4.4, 1.2, 0, induk, KAYU_GELAP, 'meja_rapat'); for (let i = 0; i < 4; i++) { const xx = 10.35 + i * 1.1; kursi(xx, 1.25, Math.PI, induk); kursi(xx, 2.95, 0, induk); }
  for (const [n, z, putar] of [[1, 1.25, 0], [2, 1.25, 0], [0, 1.25, 0], [3, 1.25, 0], [1, 2.95, Math.PI], [2, 2.95, Math.PI], [0, 2.95, Math.PI], [3, 2.95, Math.PI]]) KURSI_RAPAT.push({ x: 10.35 + n * 1.1, z, putar });
  const g = grup(12, 0.075, 0, induk, 'layar_rapat'); g.position.y = Y0 + 1.6; titikProp(g, 'layar_rapat', (g) => { kotak(2.2, 1.0, 0.06, HITAM, 0, 0, 0.035, g);
    const l = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.88), new THREE.MeshBasicMaterial({ color: '#4a7fcc' })); l.position.set(0, 0, 0.07); g.add(l); });
  tanaman(8.5, 3.5, 0.9, induk); tanaman(15.5, 3.5, 0.9, induk);
}
// R. QA 2,5-7: meja uji di dinding depan + 3 monitor + rak perangkat (hanya dibangun waktu ruangnya tampil)
function perabotQA(induk) {
  meja(4.75, 15.25, 3.4, 0.7, Math.PI, induk, KAYU, 'meja_qa'); for (const xx of [3.65, 4.75, 5.85]) monitor(xx, 15.4, Math.PI, induk);
  for (const xx of [4.15, 5.35]) { keyboard(xx, 15.01, Math.PI, induk); kursi(xx, 14.55, Math.PI, induk); KURSI_QA.push({ x: xx, z: 14.55, putar: 0 }); }
  rak(6.72, 13.2, 1.4, 0.4, 1.6, -Math.PI / 2, induk, 'perangkat', 'rak_perangkat');
}
// sayap tanpa ruang tim = lounge umum: 2 sofa berhadapan + meja kopi + karpet + tanaman
function lounge(s, induk) {
  const cx = (s.x[0] + s.x[1]) / 2, cz = (SAYAP_Z[0] + SAYAP_Z[1]) / 2, luar = s.sisi === 'kiri' ? s.x[0] + 0.6 : s.x[1] - 0.6;
  kotak(3.0, 0.012, 3.6, '#c9b8a2', cx, Y0 + 0.006, cz, induk);
  sofa(cx, cz - 1.25, 2.2, 0, induk, '#7fa0c4'); sofa(cx, cz + 1.25, 2.2, Math.PI, induk, '#7fa0c4'); mejaKopi(cx, cz, 0, induk);
  tanaman(luar, SAYAP_Z[0] + 1.75, 1, induk, undefined, 'monstera');   /* tidak di depan pintu toilet */ tanaman(luar, SAYAP_Z[1] - 0.5, 1.0, induk);
}

bangunRuang(ruangTetap()); TANDA = '[]';
segarkan(); setInterval(segarkan, 3000);

// ---------- UKURAN + PUTARAN ----------
function ukur() {
  const w = wadah.clientWidth || innerWidth, h = wadah.clientHeight || innerHeight, a = w / h, s = Math.min(20, Math.max(11.5, 14.6 / a));   // 14,6 m = setengah lebar kantor di layar: dunia yang menyempit (panel kanan) tetap memuat seluruh kantor
  kamera.left = -s * a; kamera.right = s * a; kamera.top = s; kamera.bottom = -s; kamera.updateProjectionMatrix();
  renderer.setSize(w, h); label.setSize(w, h);
}
addEventListener('resize', ukur); ukur();
(function putar() { requestAnimationFrame(putar); kontrol.update(); for (const f of DETAK) f(performance.now() / 1000); renderer.render(adegan, kamera); label.render(adegan, kamera); })();

window.KANTOR = { ukur, resepsionis: RESEP, isiProp: () => { propLepas = true; susunProp(); }, THREE, adegan, akar, kamera, kontrol, open: OPEN, aturDinding, kotak, silinder, bahan, DETAK,
  ruang: () => RUANG_KINI, head: () => HEAD, agen: () => AGEN, kursiTim: KURSI_TIM, kursiOpen: KURSI_OPEN, kursiQA: KURSI_QA, kursiRapat: KURSI_RAPAT, rapat: () => RAPAT, cariRapat, namaQA, SAYAP, SAYAP_Z, wadah, papan: () => gPapan.children, penghalang, versi: () => VERSI, pintuMasuk: { x: 12, z: D + 0.2 }, bangunRuang, cariHead, ruangTim, ruangTetap, RUANG_TETAP, RUANG_QA, RUANG_RAPAT };
