/* ============================================================================
   LABEL DI ATAS KEPALA
   Kerja / Tanya: baris 1 titik status + nama, baris 2 status + apa yang dikerjakan. Nunggu / Diam: satu baris "<nama> - Standby" saja. "!" = sesi itu menunggu jawaban user.
   - Sumber: KARAKTER3D.TOKOH (karakter = sesi hidup, dari /api/sesi) + PERLU ("Butuh jawabanmu") + MCHAT (Chat Master). Permintaan tambahan hanya /api/ringkas.
   - Teks tugas sesi yang kerja = ringkasan Haiku (POST /api/ringkas; hemat kuota, lihat server.py), hanya diminta selagi kantor terlihat.
     Belum ada / gagal / mati = potongan tugas terakhir.
   - Yang kerja / bertanya tampil lengkap; yang lain ringkas, terbuka saat disorot atau kamera didekatkan. Label bertumpuk digeser ke atas + garis penunjuk.
   - Klik label atau karakter = chat sesinya (anggota tim dialihkan ke Lead oleh bukaChatSesi); CEO = gelembung chat.
   ============================================================================ */
const tunggu = () => new Promise((r) => { const cek = () => (window.KARAKTER3D && window.KANTOR ? r() : setTimeout(cek, 80)); cek(); });
await tunggu();
const K = window.KANTOR, { TOKOH } = window.KARAKTER3D, THREE = K.THREE, wadah = K.wadah, kanvas = wadah.querySelector('canvas');
const ZOOM_LENGKAP = 1.9, JARAK = 5, NPC = { satpam: 'Satpam', barista: 'Barista', resepsionis: 'Resepsionis', tamu: 'Tamu', cleaning: 'Cleaning service' };   // figuran lalu-lalang (hidup.js) sengaja tanpa label: bukan sesi
const lapis = document.createElement('div'); lapis.className = 'lapisOverhead'; wadah.appendChild(lapis);
const SVG = 'http://www.w3.org/2000/svg', garis = document.createElementNS(SVG, 'svg'); garis.classList.add('ohGaris'); lapis.appendChild(garis);

// ---------- ringkasan Haiku ----------
let RINGKAS = {}, jedaR = 0;
async function ambilRingkas() {
  if (document.hidden || document.body.classList.contains('modeChat') || Date.now() < jedaR) return;   // kantor tidak terlihat = tidak memakai kuota
  if (![...TOKOH.values()].some((t) => t.jenis === 'pegawai' && t.agen && t.agen.status === 'jalan')) return;
  try { const r = await postToken('/api/ringkas', { headers: { 'Content-Type': 'application/json' }, body: '{}' }); if (!r.ok) { jedaR = Date.now() + 120000; return; }
    const d = await r.json(); if (d.mati) { jedaR = Date.now() + 600000; return; }
    RINGKAS = Object.fromEntries(Object.entries(d.ringkas || {}).map(([k, v]) => { const s = String(v).replace(/^lagi\s+/i, ''); return [k, s.charAt(0).toUpperCase() + s.slice(1)]; })); }   // "Kerja" sudah tertulis di label
  catch (e) { jedaR = Date.now() + 60000; }
}
setInterval(ambilRingkas, 12000); setTimeout(ambilRingkas, 1500);

// ---------- teks ----------
const polos = (t) => String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#>|]+/g, '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
const bersih = (t) => polos(t).replace(/^(\[[^\]]*\]\s*)+/, '').replace(/^\(ke [^)]*\)\s*/i, '').replace(/^(tugas|perintah)\b[^:]{0,150}:\s*/i, '').replace(/^user (minta|menyuruh|mau|ingin)\s+/i, '').replace(/^["'“”\s]+|["'“”\s]+$/g, '');
const kalimat = (t, maks = 84) => { let s = bersih(t); const m = s.match(/^.{12,}?[.!?](?=\s|$)/); if (m) s = m[0].replace(/\.$/, ''); if (s.length > maks) s = s.slice(0, maks).replace(/\s+\S*$/, '') + '…'; return s ? s[0].toUpperCase() + s.slice(1) : ''; };
const tugas = (a) => { for (const t of [a.tugas_kini, ...(a.tugas || []).map((x) => x.teks)]) if (bersih(t).length >= 14) return kalimat(t); return kalimat(a.tugas_kini || a.deskripsi); };   // balasan singkat ("Ya, putar") = pakai tugas sebelumnya
const perlu = (a) => { try { return PERLU.item.find((x) => !PERLU.tutup.has(kunciPerlu(x)) && (x.nama === a.deskripsi || (a.judul_sesi && a.peran === 'Lead' && x.nama === a.judul_sesi))); } catch (e) { return null; } };
const namaDari = (a, t) => { if (!t.tim) return a.deskripsi; const L = K.agen().find((x) => x.id === t.tim), n = L && L.id !== a.id ? L.deskripsi : ''; return n && a.deskripsi.startsWith(n + ' - ') ? a.deskripsi.slice(n.length + 3) : a.deskripsi; };
function isiDari(t) {
  if (NPC[t.jenis]) return { npc: true, nama: NPC[t.jenis], st: 'npc', kata: '', teks: '' };
  if (t.jenis === 'figuran') return null;
  const a = t.agen, gerak = window.HIDUP && HIDUP.ORANG.get(t.id);
  if (t.pulang && a) return { npc: true, nama: namaDari(a, t) + ' pulang', st: 'npc', kata: '', teks: '' };
  if (t.jenis === 'ceo') { let sibuk = false, tanya = false; try { sibuk = MCHAT.status === 'sibuk'; tanya = MCHAT.tanyaAktif != null; } catch (e) {}
    return { nama: 'CEO', st: tanya ? 'tanya' : sibuk ? 'jalan' : a ? 'menunggu' : 'mati', kata: tanya ? 'Tanya' : sibuk ? 'Kerja' : a ? 'Siap' : 'Tidur',
      teks: tanya ? 'menunggu jawabanmu di chat' : sibuk && a ? tugas(a) : a ? 'menunggu perintahmu' : 'kirim pesan untuk membangunkan' }; }
  if (!a) return null;
  const rp = gerak && gerak.jenis === 'rapat' && K.rapat().get(a.id);
  const p = perlu(a), nama = namaDari(a, t), penuh = a.deskripsi;
  if (p) return { nama, penuh, st: 'tanya', kata: 'Tanya', teks: kalimat(p.teks || p.tanya || p.isi) || 'menunggu jawabanmu' };
  if (rp) return { nama, penuh, st: 'jalan', kata: 'Rapat', teks: 'dengan ' + rp.join(', ') };   // obrolan antar Head
  if (a.status === 'jalan') return { nama, penuh, st: 'jalan', kata: gerak && gerak.lapor ? 'Lapor' : 'Kerja', teks: gerak && gerak.lapor ? 'ke CEO' : RINGKAS[a.id] || tugas(a) };
  return { nama, penuh, st: a.status === 'diam' ? 'diam' : 'menunggu', kata: '- Standby', teks: '' };
}

// ---------- elemen ----------
const LBL = new Map();   // id tokoh -> { el, ln, t, w, h, kunci, x, y, st, npc }
let sorot = null, kotor = true;
const buka = (t) => { if (NPC[t.jenis] || !window.KV2) return; if (t.jenis === 'ceo') window.KV2.bukaCEO(); else if (t.agen) window.KV2.bukaChatSesi(t.agen); };
const aturSorot = (id) => { if (id === sorot) return; const lm = LBL.get(sorot), br = LBL.get(id); if (lm) lm.el.classList.remove('sorot'); if (br) br.el.classList.add('sorot'); sorot = id; };
function buat(t) {
  const el = document.createElement('button'); el.type = 'button'; el.className = 'oh';
  el.innerHTML = '<span class="oh1"><i></i><b></b><em>!</em></span><span class="oh2"><u></u><span></span></span>'; lapis.appendChild(el);
  const ln = document.createElementNS(SVG, 'line'); garis.appendChild(ln);
  el.addEventListener('pointerenter', () => aturSorot(t.id)); el.addEventListener('pointerleave', () => aturSorot(null)); el.addEventListener('click', () => buka(LBL.get(t.id).t));
  const L = { el, ln, t }; LBL.set(t.id, L); return L;
}
function segarkan() {
  for (const [id, L] of LBL) if (!TOKOH.has(id)) { L.el.remove(); L.ln.remove(); LBL.delete(id); if (sorot === id) sorot = null; kotor = true; }
  for (const t of TOKOH.values()) { const s = isiDari(t); if (!s) continue; const L = LBL.get(t.id) || buat(t); L.t = t;
    const kunci = JSON.stringify(s); if (L.kunci === kunci) continue; L.kunci = kunci; L.st = s.st; L.npc = !!s.npc; kotor = true;
    L.el.dataset.st = s.st; L.el.querySelector('b').textContent = s.nama; L.el.querySelector('u').textContent = s.kata; L.el.querySelector('.oh2 span').textContent = s.teks;
    L.el.disabled = L.npc; L.el.setAttribute('aria-label', [s.penuh || s.nama, s.kata.replace('- ', ''), s.teks].filter(Boolean).join(', ')); L.el.title = s.npc ? '' : (s.penuh || s.nama) + ': klik untuk membuka chat'; }
}

// ---------- letak: jangkar = atas kepala; label yang bertumpuk atau menutupi kepala orang lain didorong ke atas ----------
const P = new THREE.Vector3(), cap = {};
const layar = (x, y, z) => { P.set(x, y, z).project(K.kamera); return [(P.x + 1) / 2 * cap.w, (1 - P.y) / 2 * cap.h]; };
const jepit = (v, a, b) => Math.min(b, Math.max(a, v));
const lewat = (x1, y1, x2, y2, r) => { for (let i = 1; i < 8; i++) { const x = x1 + (x2 - x1) * i / 8, y = y1 + (y2 - y1) * i / 8; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; } return false; };   // garis penunjuk menembus kotak r
const jalan = (t) => { const o = window.HIDUP && HIDUP.ORANG.get(t.id); return !!(o && o.jalur); };   // sedang berjalan: labelnya ikut di atas kepala, tidak ikut ditata
function ikut(L) { const p = L.t.wadah.position; [L.ax, L.ay] = layar(p.x, 0.035 + L.t.tinggi + 0.04, p.z); L.x = L.ax; L.y = L.ay - 7; L.ln.style.display = 'none'; L.el.style.transform = `translate(${L.x.toFixed(1)}px, ${L.y.toFixed(1)}px) translate(-50%, -100%)`; }
const kena = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
function tata() {
  cap.w = wadah.clientWidth; cap.h = wadah.clientHeight; const pxM = K.kamera.zoom * cap.h / (K.kamera.top - K.kamera.bottom), lengkap = K.kamera.zoom >= ZOOM_LENGKAP;
  if (lengkap !== cap.lengkap) { cap.lengkap = lengkap; lapis.classList.toggle('lengkap', lengkap); kotor = true; }
  if (kotor) { const s = LBL.get(sorot); if (s) s.el.classList.remove('sorot'); for (const L of LBL.values()) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; } if (s) s.el.classList.add('sorot'); kotor = false; }   // ukuran tanpa sorotan
  const daf = [...LBL.values()].filter((L) => !jalan(L.t)); for (const L of daf) { const p = L.t.wadah.position; [L.ax, L.ay] = layar(p.x, 0.035 + L.t.tinggi + 0.04, p.z); L.kepala = [L.ax - 0.27 * pxM, L.ay, L.ax + 0.27 * pxM, L.ay + 0.5 * pxM]; }
  const orang = [...daf]; for (const t of TOKOH.values()) if (!LBL.has(t.id) && !jalan(t)) { const p = t.wadah.position, [ax, ay] = layar(p.x, 0.035 + t.tinggi + 0.04, p.z); orang.push({ kepala: [ax - 0.27 * pxM, ay, ax + 0.27 * pxM, ay + 0.5 * pxM] }); }   // figuran tanpa label: kepalanya juga tidak ditutupi
  daf.sort((a, b) => b.ay - a.ay); const isi = [], tarik = [], ruang = K.papan().filter((g) => g.userData.papan).map((g) => { const L = g.userData.papan.lebar / 2, v = Math.abs(g.rotation.y) > 1, [x0, y0] = layar(g.position.x - (v ? 0 : L), g.position.y, g.position.z + (v ? L : 0)), [x1, y1] = layar(g.position.x + (v ? 0 : L), g.position.y, g.position.z - (v ? L : 0)), t = 0.17 * pxM; return [Math.min(x0, x1), Math.min(y0, y1) - t, Math.max(x0, x1), Math.max(y0, y1) + t]; });   // papan nama ruang: sebisanya tidak tertutup label
  for (const L of daf) { let pilih = null;
    for (const f of [0, -0.3, 0.3, -0.5, 0.5, -0.75, 0.75, -1, 1]) { const dx = f * L.w; const x = L.ax + dx; let y = L.ay - 7;
      for (let i = 0; i < 30; i++) { const r = [x - L.w / 2 - JARAK, y - L.h - JARAK, x + L.w / 2 + JARAK, y], n = isi.find((q) => kena(r, q)) || orang.find((o) => o !== L && kena(r, o.kepala))?.kepala; if (!n) break; y = n[1] - 1; }
      const kaki = jepit(L.ax, x - L.w / 2 + 8, x + L.w / 2 - 8), silang = isi.filter((q) => lewat(kaki, y, L.ax, L.ay, q)).length + orang.filter((o) => o !== L && lewat(kaki, y, L.ax, L.ay, o.kepala)).length + tarik.filter((q) => lewat(...q, [x - L.w / 2, y - L.h, x + L.w / 2, y])).length;
      const biaya = L.ay - y + Math.abs(dx) * 0.5 + silang * 70 + ruang.filter((q) => kena([x - L.w / 2, y - L.h, x + L.w / 2, y], q)).length * 60 + (x - L.w / 2 < 2 || x + L.w / 2 > cap.w - 2 || y - L.h < 2 ? 200 : 0); if (!pilih || biaya < pilih.biaya) pilih = { x, y, biaya }; }
    L.x = pilih.x; L.y = pilih.y; isi.push([L.x - L.w / 2, L.y - L.h, L.x + L.w / 2, L.y]); tarik.push([jepit(L.ax, L.x - L.w / 2 + 8, L.x + L.w / 2 - 8), L.y, L.ax, L.ay]);
    L.el.style.transform = `translate(${L.x.toFixed(1)}px, ${L.y.toFixed(1)}px) translate(-50%, -100%)`;
    const jauh = L.ay - L.y > 14 || Math.abs(L.x - L.ax) > 2; L.ln.style.display = jauh ? '' : 'none';
    if (jauh) { L.ln.setAttribute('x1', jepit(L.ax, L.x - L.w / 2 + 8, L.x + L.w / 2 - 8)); L.ln.setAttribute('y1', L.y - 1); L.ln.setAttribute('x2', L.ax); L.ln.setAttribute('y2', L.ay); } }
}
let tanda = '';
K.DETAK.push(() => { const k = K.kamera, diam = []; for (const x of TOKOH.values()) diam.push(jalan(x) ? x.id : x.wadah.position.x.toFixed(2) + '/' + x.wadah.position.z.toFixed(2));
  const t = [k.position.x, k.position.y, k.position.z, k.zoom, wadah.clientWidth, wadah.clientHeight].map((v) => +(+v).toFixed(4)).join() + diam.join();
  if (t !== tanda || kotor) { tanda = t; k.updateMatrixWorld(); tata(); }   // tata letak penuh hanya kalau kamera / isi / siapa yang diam berubah
  for (const L of LBL.values()) { const j = jalan(L.t); if (j !== L.jalan) { L.jalan = j; L.el.classList.toggle('jalan', j); } if (j) ikut(L); } });
segarkan(); setInterval(segarkan, 600);
document.fonts?.ready.then(() => { kotor = true; });

// ---------- klik / sorot karakter di dunia 3D (geser kamera bukan klik) ----------
const diTitik = (e) => { const r = kanvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, pxM = K.kamera.zoom * cap.h / (K.kamera.top - K.kamera.bottom); let ada = null;
  for (const L of LBL.values()) if (!L.npc && Math.abs(x - L.ax) < 0.3 * pxM && y > L.ay - 4 && y < L.ay + 1.05 * pxM && (!ada || L.ay > ada.ay)) ada = L; return ada; };
let tekan = null;
kanvas.addEventListener('pointerdown', (e) => { tekan = e.button === 0 ? [e.clientX, e.clientY] : null; });
kanvas.addEventListener('pointerup', (e) => { if (!tekan || Math.hypot(e.clientX - tekan[0], e.clientY - tekan[1]) > 5) return; tekan = null; const L = diTitik(e); if (L) buka(L.t); });
kanvas.addEventListener('pointermove', (e) => { if (e.buttons) return; const L = diTitik(e); aturSorot(L ? L.t.id : null); kanvas.style.cursor = L ? 'pointer' : ''; });
kanvas.addEventListener('pointerleave', () => aturSorot(null));
window.OVERHEAD = { LBL, segarkan, tata };
