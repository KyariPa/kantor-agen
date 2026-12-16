/* ============================================================================
   Karakter 3D pegawai Kantor Agen
   Gaya A (chibi 3D halus), model Tripo -> Blender headless -> GLB.
   - Memuat model/<id>.glb kalau ADA; kalau belum ada, diam saja (kantor tetap jalan seperti biasa).
   - Bahan diganti MeshToonMaterial 3 tingkat (peta tekstur tetap) supaya senada dengan perabot toon kantor3d.js.
   - Duduk di kursinya (klip 'duduk') kalau GLB punya klip itu; kalau tidak, berdiri di samping kursi (klip 'idle'); tanpa klip = napas halus prosedural.
   Penambahan figur lain (satpam, barista, ...) cukup tambah baris DAFTAR.
   ============================================================================ */
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const Y0 = 0.035;                    // tinggi lantai ruang (sama dengan kantor3d.js)
const HADAP_KAMERA = Math.PI / 4;    // kamera isometrik dari (+x, +z): depan model (+z) diputar 45°
// duduk: titik kursi di kantor3d.js (x, z) + arah hadapnya -> klip 'duduk' (mengetik). berdiri: dipakai kalau GLB tidak punya klip 'duduk' -> klip 'idle'.
// GLB sudah berukuran nyata (tinggi 1,35 m, telapak y 0, depan +Z, titik nol di antara telapak), jadi tidak diskalakan lagi.
const DAFTAR = [
  { id: 'ceo', berkas: 'model/kantor_ceo.glb', duduk: { x: 19.25, z: 12.55, putar: 0 }, berdiri: { x: 18.45, z: 12.45, putar: HADAP_KAMERA } },            // R. CEO, menghadap sofa tamu
  // PEGAWAI tidak di sini: satu per sesi hidup (lihat PEGAWAI di bawah).
  // klip = klip khusus selain 'duduk'; benda = mesh di GLB yang hanya dipakai klip itu
  { id: 'satpam', berkas: 'model/kantor_satpam.glb', tengadah: 0.24, berdiri: { x: 13.95, z: 14.9, putar: HADAP_KAMERA } },                                              // Lobi, di samping pintu masuk
  { id: 'barista', berkas: 'model/kantor_barista.glb', klip: 'saji', benda: 'nampan', berdiri: { x: 4.75, z: 1.1, putar: HADAP_KAMERA } },              // Pantri, di samping mesin kopi, membawa nampan kopi
  // cleaning service (aktif kalau model/kantor_cleaning.glb ada): keliling mengepel (hidup.js hidupCleaning); pel = mesh `pel` di GLB
  { id: 'cleaning', berkas: 'model/kantor_cleaning.glb', klip: 'ngepel', benda: 'pel', berdiri: { x: 5.25, z: 7.2, putar: HADAP_KAMERA } },
];

const tungguKantor = () => new Promise((r) => { const cek = () => (window.KANTOR ? r(window.KANTOR) : setTimeout(cek, 50)); cek(); });

(async () => {
  const K = await tungguKantor(), THREE = K.THREE;
  const GRADASI = (() => { const d = new Uint8Array([90, 170, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  const keToon = (m) => {
    const t = new THREE.MeshToonMaterial({ color: m.color ? m.color.clone() : new THREE.Color('#ffffff'), map: m.map || null, gradientMap: GRADASI,
      transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, side: m.side });
    if (m.emissive && m.emissiveMap) { t.emissive = m.emissive.clone(); t.emissiveMap = m.emissiveMap; }
    t.name = m.name; m.dispose(); return t;
  };
  const grup = new THREE.Group(); grup.name = 'Karakter3D'; K.akar.add(grup);
  const loader = new GLTFLoader(), jam = new THREE.Clock(), MIKSER = [], NAPAS = [], TENGADAH = [], QI = new THREE.Quaternion(), QR = new THREE.Quaternion(), KANAN = new THREE.Vector3();
  const muat = (url) => new Promise((ok) => loader.load(url, ok, undefined, () => ok(null)));

  const TOKOH = new Map();   // id ('ceo' | 'satpam' | 'barista' | id sesi) -> { id, jenis, wadah, mikser, agen, tinggi }; dipakai overhead.js
  const siapkan = (gltf, ubah) => { const model = SkeletonUtils.clone(gltf.scene);
    model.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = ubah && !/^(gelas|nampan)/.test(o.name) ? ubah(o.material) : Array.isArray(o.material) ? o.material.map(keToon) : keToon(o.material); });
    return model; };
  const cariKlip = (gltf, n) => gltf.animations.find((a) => a.name.toLowerCase() === n);
  // ---------- KLIP per tokoh: main(t, nama, laju) = pindah klip dengan peralihan halus. Klip yang belum ada di GLB = pengganti terdekat. ----------
  const GANTI = { santai: 'duduk', ngobrol: 'idle', minum: 'idle', jalan: 'idle', jalan_saji: 'saji', ngobrol_duduk: 'duduk', saji: 'idle', duduk: 'idle', ngepel: 'idle', jalan_pel: 'jalan' }, BENDA = { nampan: ['saji', 'jalan_saji'], gelas: ['minum'], pel: ['ngepel', 'jalan_pel'] };
  function main(t, nama, laju = 1, alih = 0.28) { if (!t.gltf) return; let n = nama; while (n && !cariKlip(t.gltf, n)) n = GANTI[n]; if (!n) return;
    if (t.klip !== n) { const klip = cariKlip(t.gltf, n), a = t.mikser.clipAction(klip), lama = t.aksi; a.reset(); a.time = Math.random() * klip.duration; a.play(); if (lama && alih) a.crossFadeFrom(lama, alih, false); else if (lama) lama.stop(); t.aksi = a; t.klip = n;
      for (const o of t.benda) o.visible = BENDA[o.userData.benda].includes(n); }
    t.aksi.setEffectiveTimeScale(laju); }
  const pasangKlip = (t, gltf, model) => { t.gltf = gltf; t.benda = []; model.traverse((o) => { if (!o.isMesh) return; const b = Object.keys(BENDA).find((k) => o.name.startsWith(k) || (o.parent && o.parent.name.startsWith(k))); if (b) { o.userData.benda = b; o.visible = false; t.benda.push(o); } });
    t.mikser = new THREE.AnimationMixer(model); MIKSER.push(t.mikser); return t; };

  for (const d of DAFTAR) {
    const gltf = await muat(d.berkas + '?v=' + Date.now());
    if (!gltf) { console.info('[karakter3d] belum ada', d.berkas); continue; }
    const model = siapkan(gltf);
    const duduk = d.duduk && cariKlip(gltf, 'duduk'), p = duduk ? d.duduk : d.berdiri;
    const wadah = new THREE.Group(); wadah.name = 'Karakter_' + d.id; wadah.position.set(p.x, Y0, p.z); wadah.rotation.y = p.putar; wadah.add(model); grup.add(wadah);
    const t = pasangKlip({ id: d.id, jenis: d.id, wadah, agen: null, rumah: p, klipRumah: duduk ? 'duduk' : d.klip || 'idle', tinggi: duduk ? 1.56 : d.id === 'barista' ? 1.46 : 1.4 }, gltf, model);
    if (gltf.animations.length) { main(t, t.klipRumah, 1, 0);
      if (d.tengadah) { let kepala = null; model.traverse((o) => { if (o.isBone && !kepala && /head$/i.test(o.name)) kepala = o; }); if (kepala) TENGADAH.push({ kepala, wadah, sudut: d.tengadah, asli: kepala.quaternion.clone(), hasil: new THREE.Quaternion(9, 9, 9, 9) }); } }   // lidah topi menutupi mata dari kamera atas
    else NAPAS.push({ o: model, s: 1, fase: Math.random() * 6.28 });
    TOKOH.set(d.id, t);
    console.info('[karakter3d] dimuat', d.id, { segitiga: hitungSegitiga(model), klip: gltf.animations.map((a) => a.name) });
  }

  // ---------- PEGAWAI = SESI HIDUP ----------
  // Satu karakter per sesi / subagen yang hidup: Lead bertim + anggotanya di ruang timnya, sisanya di Open Space. Sesi mati = kursi kosong. Chat Master = CEO.
  // Kursi LENGKET: selama sesi hidup dan ruangnya ada, kursinya tidak berpindah waktu sesi lain datang / pergi.
  const gPegawai = await muat('model/kantor_pegawai.glb?v=' + Date.now());
  // gerak ngobrol sambil duduk: GERAK badan atas dipinjam dari CEO (rangka sama), dihitung sebagai selisih terhadap pose 'duduk' masing-masing supaya badan pegawai tidak bungkuk;
  // pinggul + kaki diam di pose 'duduk' pegawai. Dipakai di R. Rapat dan oleh resepsionis.
  { const gc = TOKOH.get('ceo') && TOKOH.get('ceo').gltf, a = gc && cariKlip(gc, 'ngobrol_duduk'), c0 = gc && cariKlip(gc, 'duduk'), p0 = gPegawai && cariKlip(gPegawai, 'duduk');
    if (a && c0 && p0 && !cariKlip(gPegawai, 'ngobrol_duduk')) { const atas = /(Waist|Spine|Neck|Head|Clavicle|arm|Hand)[^.]*\.quaternion$/i, awal = (k, n) => { const t = k.tracks.find((x) => x.name === n); return t && Array.from(t.values.slice(0, t.getValueSize())); };
      const Q = (v, i = 0) => new THREE.Quaternion(v[i], v[i + 1], v[i + 2], v[i + 3]), jalur = p0.tracks.map((t) => { const g = atas.test(t.name) && a.tracks.find((x) => x.name === t.name), r = g && awal(c0, t.name); if (!r) return new t.constructor(t.name, [0], awal(p0, t.name));
        const geser = Q(awal(p0, t.name)).multiply(Q(r).invert()), v = new Float32Array(g.values.length); for (let i = 0; i < v.length; i += 4) geser.clone().multiply(Q(g.values, i)).toArray(v, i); return new THREE.QuaternionKeyframeTrack(t.name, g.times, v); });
      gPegawai.animations.push(new THREE.AnimationClip('ngobrol_duduk', a.duration, jalur)); } }
  const KEMEJA = [null, '#7fa8d9', '#8cc5a2', '#e3a08a', '#c9a6dc', '#e6c66f', '#8fc7cf', '#d98fa8', '#a9b7c9', '#b9cf7f'], NK = KEMEJA.length, BAHAN_KEMEJA = new Map(), DUDUK = new Map();   // id -> { kunci, kemeja }
  const acak = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  // kemeja putih diberi warna: hanya piksel terang tak berwarna, dan hanya di segitiga yang BUKAN milik tulang kepala (gigi tetap putih)
  function teksturKemeja(peta, warna) {
    const im = peta.image, c = document.createElement('canvas'), L = document.createElement('canvas'); c.width = L.width = im.width; c.height = L.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true }), q = L.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    gPegawai.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const a = o.geometry.attributes, ix = o.geometry.index, kepala = new Set(o.skeleton.bones.map((b, i) => (/head|neck/i.test(b.name) ? i : -1)));
      const diKepala = (v) => { let m = 0, t = 0; for (let k = 0; k < 4; k++) { const w = a.skinWeight.getComponent(v, k); if (w > m) { m = w; t = a.skinIndex.getComponent(v, k); } } return kepala.has(t); };
      q.fillStyle = q.strokeStyle = '#fff'; q.lineWidth = 2; q.beginPath();
      for (let i = 0; i < ix.count; i += 3) { const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (v.every(diKepala)) continue; v.forEach((k, n) => q[n ? 'lineTo' : 'moveTo'](a.uv.getX(k) * L.width, a.uv.getY(k) * L.height)); q.closePath(); }
      q.fill(); q.stroke(); });
    const d = g.getImageData(0, 0, c.width, c.height), m = q.getImageData(0, 0, c.width, c.height).data, w = new THREE.Color(warna).convertLinearToSRGB(), p = d.data;
    for (let i = 0; i < p.length; i += 4) { if (!m[i + 3]) continue; const x = Math.max(p[i], p[i + 1], p[i + 2]), n = Math.min(p[i], p[i + 1], p[i + 2]), jenuh = (x - n) / (x || 1);
      const k = Math.min(1, Math.max(0, (x - 120) / 50)) * Math.min(1, Math.max(0, (0.2 - jenuh) / 0.07)); if (!k) continue;
      p[i] *= 1 - k + k * w.r * 1.05; p[i + 1] *= 1 - k + k * w.g * 1.05; p[i + 2] *= 1 - k + k * w.b * 1.05; }
    g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = peta.flipY; t.colorSpace = peta.colorSpace; t.wrapS = peta.wrapS; t.wrapT = peta.wrapT; t.channel = peta.channel; t.anisotropy = 4; return t;
  }
  const bahanKemeja = (i) => (asli) => { if (!BAHAN_KEMEJA.has(i)) { const m = keToon(asli.clone()); if (KEMEJA[i] && m.map) m.map = teksturKemeja(m.map, KEMEJA[i]); BAHAN_KEMEJA.set(i, m); } return BAHAN_KEMEJA.get(i); };
  const sid = (a) => String(a.id || '').replace(/^sesi-/, '');
  const kursiDari = (k) => { const [j, id, n] = k.split('|'); return j === 'qa' ? K.kursiQA[+n] : j === 'open' ? K.kursiOpen[+n] : (K.kursiTim.get(id) || [])[+n]; };
  function lepas(id) { const t = TOKOH.get(id); if (!t) return; grup.remove(t.wadah); const i = MIKSER.indexOf(t.mikser); if (i >= 0) MIKSER.splice(i, 1); t.mikser.stopAllAction(); t.mikser.uncacheRoot(t.mikser.getRoot()); t.wadah.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); TOKOH.delete(id); }
  function buatPegawai(id, kemeja, rumah, jenis = 'pegawai') { const model = siapkan(gPegawai, bahanKemeja(kemeja)), wadah = new THREE.Group(); wadah.name = 'Karakter_' + jenis + '_' + id; wadah.add(model); grup.add(wadah);
    const t = pasangKlip({ id, jenis, wadah, agen: null, rumah, tinggi: 1.54 }, gPegawai, model); wadah.position.set(rumah.x, Y0, rumah.z); wadah.rotation.y = rumah.putar; TOKOH.set(id, t); return t; }
  const kerja = (a) => a.status === 'jalan';
  // di kursinya sendiri: yang kerja mengetik, yang lain duduk santai. Selagi t.giat (hidup.js sedang menggerakkannya) tidak disentuh.
  const diRumah = (t) => { const p = t.rumah; t.wadah.position.set(p.x, Y0, p.z); t.wadah.rotation.y = p.putar; main(t, t.agen && kerja(t.agen) ? 'duduk' : 'santai', t.agen && kerja(t.agen) ? 1 : cariKlip(gPegawai, 'santai') ? 1 : 0.3); };
  let awal = true;
  function aturPegawai() {
    const agen = K.agen(), hidup = agen.filter((a) => a.status !== 'selesai' && !a.master), lead = hidup.filter((a) => a.peran === 'Lead'), ceo = TOKOH.get('ceo');
    if (ceo) ceo.agen = agen.find((a) => a.master === 'aktif' && a.status !== 'selesai') || null;
    if (!gPegawai) return; const H = window.HIDUP;
    const induk = (a) => { const l = a.peran === 'Lead' ? a : lead.find((x) => x.sesi === a.sesi); return (l && l.induk && lead.find((x) => sid(x) === l.induk)) || l || null; };
    const urut = hidup.map((a) => { const h = induk(a); return { a, tim: h && K.kursiTim.has(h.id) ? h.id : null, n: h && h.id === a.id ? 0 : a.peran === 'Lead' ? 1 : 2 }; }).sort((p, q) => p.n - q.n || String(p.a.id).localeCompare(String(q.a.id)));
    for (const id of [...DUDUK.keys()]) { const u = urut.find((x) => x.a.id === id), [j, t] = DUDUK.get(id).kunci.split('|'); if (!u || !kursiDari(DUDUK.get(id).kunci) || (j === 'tim' && u.tim !== t) || (j === 'open' && u.tim && !DUDUK.get(id).luber) || (j === 'qa' && u.tim) || (j === 'open' && K.kursiQA.length && !u.tim && K.namaQA(u.a))) DUDUK.delete(id); }
    const isi = new Set([...DUDUK.values()].map((x) => x.kunci));
    for (const { a, tim } of urut) { if (DUDUK.has(a.id)) continue; const coba = [];
      if (tim) K.kursiTim.get(tim).forEach((_, n) => coba.push(`tim|${tim}|${n}`)); else if (K.namaQA(a)) K.kursiQA.forEach((_, n) => coba.push(`qa||${n}`)); K.kursiOpen.forEach((_, n) => coba.push(`open||${n}`));
      const kunci = coba.find((k) => !isi.has(k)); if (!kunci) continue; isi.add(kunci);
      const pakai = new Set([...DUDUK.values()].map((x) => x.kemeja)), w0 = acak(a.deskripsi) % NK; let kemeja = w0; for (let i = 0; i < NK; i++) if (!pakai.has((w0 + i) % NK)) { kemeja = (w0 + i) % NK; break; }
      DUDUK.set(a.id, { kunci, kemeja, luber: !!tim && kunci.startsWith('open') }); }
    for (const id of [...TOKOH.keys()]) { const t = TOKOH.get(id); if (t.jenis !== 'pegawai' || DUDUK.has(id) || t.pulang) continue; if (H && !awal) { t.pulang = true; H.pulang(t, () => lepas(id)); } else lepas(id); }   // sesi selesai: pulang lewat pintu lobi
    for (const { a, tim } of urut) { const d = DUDUK.get(a.id); if (!d) continue; let t = TOKOH.get(a.id); const p = kursiDari(d.kunci);
      if (t && t.pulang) { t.pulang = false; t.rumah = p; t.agen = a; if (H) H.kembali(t); }   // sesinya hidup lagi sebelum sampai pintu
      const baru = !t; if (baru) t = buatPegawai(a.id, d.kemeja, p);
      const pindah = t.rumah.x !== p.x || t.rumah.z !== p.z; t.agen = a; t.tim = tim; if (pindah && H) H.berangkat(t); t.rumah = p;
      if (H && !awal && baru) H.datang(t); else if (H && pindah) H.kembali(t);
      if (!t.giat) diRumah(t); }
    awal = false;
  }
  if (!gPegawai) console.info('[karakter3d] belum ada model/kantor_pegawai.glb');
  K.DETAK.push((t) => { const dt = Math.min(jam.getDelta(), 0.1); for (const m of MIKSER) m.update(dt);
    for (const { kepala, wadah, sudut, asli, hasil } of TENGADAH) { if (kepala.quaternion.equals(hasil)) kepala.quaternion.copy(asli); else asli.copy(kepala.quaternion); kepala.parent.updateWorldMatrix(true, false); kepala.parent.getWorldQuaternion(QI); KANAN.set(1, 0, 0).applyQuaternion(wadah.quaternion).applyQuaternion(QI.invert()); kepala.quaternion.premultiply(QR.setFromAxisAngle(KANAN, -sudut)); hasil.copy(kepala.quaternion); }   // mixer hanya menulis kalau nilainya berubah: simpan yang asli supaya kemiringan tidak menumpuk
    for (const n of NAPAS) { const k = 1 + Math.sin(t * 1.6 + n.fase) * 0.012; n.o.scale.set(n.s * (2 - k), n.s * k, n.s * (2 - k)); } });
  window.KARAKTER3D = { grup, DAFTAR, MIKSER, TOKOH, aturPegawai, main, buatPegawai, lepas, diRumah, kerja, KEMEJA, siapkanKemeja: (i) => gPegawai && gPegawai.scene.traverse((o) => { if (o.isSkinnedMesh && !/^gelas/.test(o.name)) bahanKemeja(i)(o.material); }), ada: !!gPegawai };
  aturPegawai(); setInterval(aturPegawai, 700);

  function hitungSegitiga(o) { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return n; }
})();
