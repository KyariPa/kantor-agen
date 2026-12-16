r"""Server lokal Kantor Agen. Satu proses, dua port, hanya mendengar di komputer ini (127.0.0.1 dan ::1):
  8820 = halaman Kantor + /api/sesi, /api/catatan, /api/ringkas, /api/gambar, /berkas
  8790 = Chat Master (chat_master.py), dipakai lewat terusan dari 8820
Selalu Cache-Control: no-store supaya perubahan berkas langsung tampil sesudah halaman dimuat ulang.
Jalankan: python server.py [port] [--tanpa-master]   lalu buka http://localhost:8820/
Env (opsional): KANTOR_PORT_MASTER, KANTOR_FOLDER (folder tambahan yang berkasnya boleh dibuka dari chat), CLAUDE_CONFIG_DIR."""
import functools
import http.server
import os
import socket
import sys
import threading
import time

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8820
AKAR = os.path.dirname(os.path.abspath(__file__))


import json
import re
import secrets
import urllib.request
import urllib.error
import tempfile
import urllib.parse
import sistem   # data sesi (hanya baca): sesi + subagen + catatan bersama

# ═ TERUSAN KE CHAT MASTER ═
# Semua /api/master/* dari halaman (8820) diteruskan ke penangan Chat Master di 8790 (proses yang sama, lihat nyalakan_master di bawah).
# Pengaman: Host lokal, Origin = halaman Kantor, X-Token halaman (baru tiap server menyala, disisipkan ke /master.js). Token 8790 terpisah dan tidak pernah dikirim ke halaman.
MASTER_ASAL = 'http://127.0.0.1:' + os.environ.get('KANTOR_PORT_MASTER', '8790')   # ganti kalau 8790 dipakai program lain
TOKEN_HALAMAN = secrets.token_urlsafe(24)
HOST_BOLEH = {'localhost', '127.0.0.1', '[::1]'}
MAKS_BODY = {'/api/master/lampiran': 8 * 1024 * 1024}


def token_asal():
    return _master['modul'].MASTER_TOKEN if _master['modul'] is not None else ''


def teruskan(metode, jalur, body=None, tipe=None):
    # -> (kode, content-type, byte)
    def sekali():
        h = {}
        if metode == 'POST':
            h['X-Token'] = token_asal()
            if tipe:
                h['Content-Type'] = tipe
        rq = urllib.request.Request(MASTER_ASAL + jalur, data=body if metode == 'POST' else None, headers=h, method=metode)
        try:
            with urllib.request.urlopen(rq, timeout=60) as r:
                return r.status, r.headers.get('Content-Type', 'application/json'), r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers.get('Content-Type', 'application/json'), e.read()
    try:
        return sekali()
    except (urllib.error.URLError, OSError) as e:
        return 502, 'application/json', json.dumps({'error': f'Chat Master tidak menyala: {e}'}).encode()


# THUMBNAIL GAMBAR DI CHAT.
# GET /api/gambar?p=<jalur lokal>: BACA SAJA, hanya ekstensi gambar, hanya di dalam folder yang diizinkan (realpath -> tidak bisa keluar lewat
# ../ atau tautan), maks 30 MB, Host lokal (host_ok) + tolak permintaan lintas situs (Sec-Fetch-Site) supaya halaman web luar tidak bisa mengintip.
GAMBAR_EXT = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif'}
RUMAH = os.path.expanduser('~')
FOLDER_TAMBAHAN = [p for p in os.environ.get('KANTOR_FOLDER', '').split(os.pathsep) if os.path.isabs(p)]   # mis. D:\\Proyek (pisahkan dengan ; di Windows, : di Mac/Linux)
AKAR_GAMBAR = [os.path.join(RUMAH, 'Documents'), *FOLDER_TAMBAHAN, sistem.CLAUDE_DIR, os.path.join(tempfile.gettempdir(), 'claude')]
MAKS_GAMBAR = 30 * 1024 * 1024


def jalur_gambar(p):
    """Jalur gambar yang boleh dibaca, atau None."""
    p = (p or '').strip().strip('`"\'')
    if p.startswith('~'):
        p = RUMAH + p[1:]
    if not p or not os.path.isabs(p) or p.startswith(('\\\\', '//')):
        return None
    nyata = os.path.realpath(p)
    if os.path.splitext(nyata)[1].lower() not in GAMBAR_EXT:
        return None
    nc = os.path.normcase(nyata)
    if not any(nc.startswith(os.path.normcase(os.path.realpath(a)) + os.sep) for a in AKAR_GAMBAR):
        return None
    if not os.path.isfile(nyata) or os.path.getsize(nyata) > MAKS_GAMBAR:
        return None
    return nyata


# BUKA BERKAS DARI CHAT.
# GET /berkas?jalur=<jalur>: BACA SAJA, hanya jenis di BERKAS_EXT, hanya di dalam AKAR_BERKAS (diperiksa sesudah realpath: ../, tautan, dan nama pendek 8.3 tidak bisa keluar),
# tanpa folder/berkas berawalan titik atau bernama sensitif (RE_SENSITIF). Host lokal + tolak lintas situs. HTML disajikan dalam CSP sandbox tanpa skrip: halaman ini seasal dengan Kantor,
# jadi skrip di berkas HTML tidak boleh bisa membaca token Chat Master. SVG, kode, dan JSON sengaja tidak dilayani.
BERKAS_EXT = {**GAMBAR_EXT, '.bmp': 'image/bmp', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
              '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
              **{e: 'text/plain; charset=utf-8' for e in ('.txt', '.md', '.log', '.csv', '.srt', '.vtt')}}
AKAR_BERKAS = [os.path.join(RUMAH, 'Documents'), *FOLDER_TAMBAHAN, os.path.join(os.path.dirname(sistem.MASTER_DIR), 'lampiran')]
RE_SENSITIF = re.compile(r'^\.|credential|kredensial|secret|rahasia|passw|kata[ _-]?sandi|token|api[ _-]?key|private[ _-]?key|id_(rsa|ed25519)|wallet|seed[ _-]?phrase|(^|[^a-z])(akun|sandi|env)([^a-z]|$)', re.I)
MAKS_TEKS = 10 * 1024 * 1024


def jalur_berkas(p):
    """-> (jalur nyata, None) atau (None, alasan). Di luar folder yang diizinkan selalu alasan yang sama, ada atau tidak berkasnya."""
    p = (p or '').strip().strip('`"\'').replace('/', '\\' if os.sep == '\\' else '/')
    if p.startswith('~'):
        p = RUMAH + p[1:]
    elif re.match(r'Documents[\\/]', p, re.I):   # pesan lama menulis jalur mulai dari Documents
        p = os.path.join(RUMAH, p)
    luar = 'Berkas di luar folder yang boleh dibuka dari chat (Documents dan lampiran Chat Master).'
    if not p or '\0' in p or p.startswith(('\\\\', '//')) or not os.path.isabs(p) or ':' in p[2:] or '..' in re.split(r'[\\/]', p):
        return None, luar
    nyata = os.path.realpath(p)
    sisa = next((nyata[len(a) + 1:] for a in map(os.path.realpath, AKAR_BERKAS) if os.path.normcase(nyata).startswith(os.path.normcase(a) + os.sep)), None)
    if sisa is None or any(RE_SENSITIF.search(b) for b in re.split(r'[\\/]', sisa)):
        return None, luar
    ext = os.path.splitext(nyata)[1].lower()
    if ext not in BERKAS_EXT:
        return None, 'Jenis berkas ini tidak bisa dibuka di browser.'
    if not os.path.isfile(nyata):
        return None, 'Berkasnya tidak ada (mungkin sudah dipindah atau dihapus).'
    if BERKAS_EXT[ext].startswith('text/') and os.path.getsize(nyata) > MAKS_TEKS:
        return None, 'Berkas teks ini terlalu besar untuk dibuka di browser.'
    return nyata, None


# INDUK MANUAL (opsional; contoh: induk.contoh.json).
# induk.json: {"sesi-<uuid fork>": "<uuid Lead>"}. Menimpa `induk` dari transkrip (fork dari fork mencatat sesi AKAR, bukan Lead-nya).
# Hanya tampilan: berkas ~/.claude tidak diubah. Dibaca tiap permintaan /api/sesi (kecil).
def induk_manual(data):
    try:
        with open(os.path.join(AKAR, 'induk.json'), encoding='utf-8') as f:
            peta = json.load(f)
    except Exception:
        return data
    for a in data.get('agen', []):
        if a.get('id') in peta:
            a['induk'] = peta[a['id']]
    return data


# RINGKASAN HAIKU UNTUK LABEL DI ATAS KEPALA. POST /api/ringkas (Host + Origin + X-Token seperti POST lain).
# Memakai kuota Claude user, jadi dihemat:
#   - hanya sesi Lead / fork yang SEDANG KERJA (bukan Chat Master, bukan subagen); yang menunggu memakai teks potongan di halaman;
#   - dibuat ulang hanya kalau tugasnya berganti, atau sesudah tiap RINGKAS_ALAT pemakaian alat di tugas yang sama;
#   - jeda RINGKAS_JEDA detik per sesi, satu panggilan sekaligus, paling banyak RINGKAS_PER_JAM panggilan per jam untuk semuanya;
#   - hanya jalan kalau halaman memintanya (overhead.js hanya meminta selagi tab Kantor terlihat).
# Pemanggil `claude -p --model haiku` tanpa alat: chat_master.panggil_ringkas.
RINGKAS_JEDA, RINGKAS_ALAT, RINGKAS_PER_JAM = 90, 30, 40
_ringkas = {'cache': {}, 'akhir': {}, 'panggil': [], 'kunci': threading.Lock(), 'sibuk': False, 'gagal': 0}


def kerja_ringkas(m, a, tanda):
    teks, biaya0 = None, m._ringkas['biaya']
    try:
        teks = m.panggil_ringkas(m.prompt_ringkas(a))
        if teks and re.match(r'(lagi )?(nunggu|menunggu|tunggu)', teks, re.I):
            teks = None   # bertentangan dengan status Kerja: halaman memakai potongan tugas
    except Exception:
        pass
    with _ringkas['kunci']:
        _ringkas['akhir'][a['id']] = time.time()
        _ringkas['panggil'].append((time.time(), m._ringkas['biaya'] - biaya0))
        if teks:
            _ringkas['cache'][a['id']] = {'teks': teks, 'tanda': tanda}
        else:
            _ringkas['gagal'] += 1
        _ringkas['sibuk'] = False


def api_ringkas():
    m = _master['modul']
    if m is None or not m.RINGKAS_MODEL or not m.cari_claude():
        return {'mati': True}
    agen = [a for a in induk_manual(sistem.kumpulkan(24)).get('agen', []) if a.get('peran') == 'Lead' and not a.get('master') and a.get('status') == 'jalan']
    kini = time.time()
    tanda = {a['id']: ((a.get('tugas_kini') or '')[:300], (a.get('tools') or 0) // RINGKAS_ALAT) for a in agen}
    with _ringkas['kunci']:
        cache = _ringkas['cache']
        _ringkas['panggil'] = [x for x in _ringkas['panggil'] if kini - x[0] < 3600]
        if not _ringkas['sibuk'] and len(_ringkas['panggil']) < RINGKAS_PER_JAM:
            for a in sorted(agen, key=lambda a: _ringkas['akhir'].get(a['id'], 0)):   # yang paling lama belum diringkas dulu
                if (cache.get(a['id']) or {}).get('tanda') == tanda[a['id']] or kini - _ringkas['akhir'].get(a['id'], 0) < RINGKAS_JEDA:
                    continue
                _ringkas['sibuk'] = True
                threading.Thread(target=kerja_ringkas, args=(m, a, tanda[a['id']]), name='ringkas', daemon=True).start()
                break
        for k in [k for k in cache if kini - _ringkas['akhir'].get(k, 0) > 6 * 3600]:
            del cache[k]
        # ringkasan tugas LAMA tidak dikirim: halaman memakai potongan teks sampai ringkasan tugas baru jadi
        hasil = {a['id']: cache[a['id']]['teks'] for a in agen if a['id'] in cache and cache[a['id']]['tanda'][0] == tanda[a['id']][0]}
        return {'ringkas': hasil, 'panggilanSejam': len(_ringkas['panggil']), 'biayaSejam': round(sum(x[1] for x in _ringkas['panggil']), 5), 'gagal': _ringkas['gagal']}


class Penangan(http.server.SimpleHTTPRequestHandler):
    # API hanya baca: /api/sesi = kumpulkan(24 jam) JSON, /api/catatan = catatan bersama (markdown, disusun di memori)
    def host_ok(self):
        host = (self.headers.get('Host') or '').rsplit(':', 1)[0].lower()
        if host not in HOST_BOLEH:
            self.kirim(403, 'text/plain; charset=utf-8', 'host tidak diizinkan')
            return False
        return True

    def do_POST(self):
        jalur = self.path.split('?')[0]
        maks = MAKS_BODY.get(jalur, 20000)
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            n = -1
        body = self.rfile.read(n) if 0 < n <= maks else b''
        if not self.host_ok():
            return
        if not jalur_inti_post(jalur) and jalur != '/api/ringkas':
            return self.kirim(404, 'application/json', json.dumps({'error': 'tidak ada'}))
        origin = self.headers.get('Origin')
        if origin is not None and origin not in (f'http://localhost:{PORT}', f'http://127.0.0.1:{PORT}'):
            return self.kirim(403, 'application/json', json.dumps({'error': 'origin tidak diizinkan'}))
        if not secrets.compare_digest((self.headers.get('X-Token') or '').encode(), TOKEN_HALAMAN.encode()):
            return self.kirim(403, 'application/json', json.dumps({'error': 'token salah - muat ulang halaman'}))
        if n < 0 or n > maks:
            return self.kirim(413, 'application/json', json.dumps({'error': f'body terlalu besar (maks {maks // 1024} KB)'}))
        if jalur == '/api/ringkas':   # dilayani di sini, tidak diteruskan
            return self.kirim(200, 'application/json; charset=utf-8', json.dumps(api_ringkas(), ensure_ascii=False))
        kode, ct, isi = teruskan('POST', self.path, body, self.headers.get('Content-Type'))
        self.kirim_byte(kode, ct, isi)

    def do_GET(self):
        jalur = self.path.split('?')[0]
        if not self.host_ok():
            return
        if jalur == '/master.js':   # token halaman disisipkan (dipakai X-Token POST)
            js = open(os.path.join(AKAR, 'master.js'), encoding='utf-8').read().replace('__TOKEN_MASTER__', TOKEN_HALAMAN, 1)
            return self.kirim(200, 'text/javascript; charset=utf-8', js)
        if jalur_inti(jalur):   # baca saja: diteruskan ke 8790
            kode, ct, isi = teruskan('GET', self.path)
            return self.kirim_byte(kode, ct, isi)
        if jalur == '/api/gambar':
            if (self.headers.get('Sec-Fetch-Site') or 'none') not in ('same-origin', 'none'):
                return self.kirim(403, 'text/plain; charset=utf-8', 'lintas situs ditolak')
            q = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get('p', [''])[0]
            berkas = jalur_gambar(q)
            if not berkas:
                return self.kirim(404, 'text/plain; charset=utf-8', 'tidak ada')
            with open(berkas, 'rb') as f:
                isi = f.read()
            self._simpan = True   # boleh di-cache sebentar: chat menggambar ulang, gambar tidak berkedip
            return self.kirim_byte(200, GAMBAR_EXT[os.path.splitext(berkas)[1].lower()], isi)
        if jalur == '/berkas':
            return self.kirim_berkas(urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get('jalur', [''])[0])
        if jalur == '/api/sesi':
            return self.kirim(200, 'application/json; charset=utf-8', json.dumps(induk_manual(sistem.kumpulkan(24)), ensure_ascii=False))
        if jalur == '/api/catatan':
            return self.kirim(200, 'text/plain; charset=utf-8', sistem.susun_catatan())
        if any(b.startswith('.') or b.startswith('_cadangan') for b in jalur.split('/') if b) or jalur.lower().endswith(('.py', '.log', '.pid', '.bat', '/induk.json')):   # .git/.claude/cadangan/kode server/catatan server tidak disajikan
            return self.kirim(404, 'text/plain; charset=utf-8', 'tidak ada')
        return super().do_GET()

    def kirim_berkas(self, jalur):   # lihat BUKA BERKAS DARI CHAT
        if (self.headers.get('Sec-Fetch-Site') or 'none') not in ('same-origin', 'none'):
            return self.kirim(403, 'text/plain; charset=utf-8', 'lintas situs ditolak')
        berkas, alasan = jalur_berkas(jalur)
        if not berkas:
            return self.kirim(404, 'text/plain; charset=utf-8', alasan)
        tipe = BERKAS_EXT[os.path.splitext(berkas)[1].lower()]
        try:
            f = open(berkas, 'rb')
        except OSError:
            return self.kirim(404, 'text/plain; charset=utf-8', 'Berkasnya sedang tidak bisa dibaca.')
        with f:
            n = os.fstat(f.fileno()).st_size
            a, z, kode = 0, n - 1, 200
            m = re.fullmatch(r'bytes=(\d*)-(\d*)', (self.headers.get('Range') or '').strip())   # video: geser waktu = minta sebagian
            if m and (m[1] or m[2]) and n:
                a, z = (int(m[1]), min(int(m[2]) if m[2] else n - 1, n - 1)) if m[1] else (max(0, n - int(m[2])), n - 1)
                if a > z:
                    self.send_response(416)
                    self.send_header('Content-Range', f'bytes */{n}')
                    self.send_header('Content-Length', '0')
                    return self.end_headers()
                kode = 206
            self.send_response(kode)
            self.send_header('Content-Type', tipe)
            self.send_header('Content-Length', str(z - a + 1))
            self.send_header('Accept-Ranges', 'bytes')
            if kode == 206:
                self.send_header('Content-Range', f'bytes {a}-{z}/{n}')
            self.send_header('Content-Disposition', "inline; filename*=UTF-8''" + urllib.parse.quote(os.path.basename(berkas)))
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
            self.send_header('Referrer-Policy', 'no-referrer')
            if tipe.startswith('text/'):
                self.send_header('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:")
            self.end_headers()
            f.seek(a)
            sisa = z - a + 1
            try:
                while sisa > 0 and (b := f.read(min(1 << 18, sisa))):
                    self.wfile.write(b)
                    sisa -= len(b)
            except (ConnectionError, TimeoutError):   # tab ditutup / video digeser di tengah kiriman
                self.close_connection = True

    def kirim_byte(self, kode, tipe, b):
        self.send_response(kode)
        self.send_header('Content-Type', tipe)
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def kirim(self, kode, tipe, isi):
        b = isi.encode('utf-8')
        self.send_response(kode)
        self.send_header('Content-Type', tipe)
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def end_headers(self):
        self.send_header("Cache-Control", "private, max-age=120" if getattr(self, '_simpan', False) else "no-store, max-age=0")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


class Server6(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6


def jalan(kelas, alamat):
    srv = kelas((alamat, PORT), functools.partial(Penangan, directory=AKAR))
    srv.serve_forever()


# ═ CHAT MASTER DI PROSES INI ═
# chat_master.py dimuat sebagai modul dan dilayani di 127.0.0.1:8790 dari thread latar, ditambah thread penulis catatan-bersama.md dan pembersih lampiran.
# Kalau 8790 sudah dipakai program lain, Chat Master tidak dinyalakan (kantor 3D dan daftar sesi tetap jalan).
MASTER_PORT = int(urllib.parse.urlsplit(MASTER_ASAL).port)
_master = {'modul': None}


def port_menyala(port):
    try:
        with socket.create_connection(('127.0.0.1', port), timeout=0.5):
            return True
    except OSError:
        return False


def jalur_inti(jalur):   # GET yang diteruskan/dilayani
    return jalur.startswith('/api/master') or jalur == '/api/sesi/bangun'


def jalur_inti_post(jalur):   # POST: + /api/sesi/buka (tombol "Buka sesi" di kartu "Butuh jawabanmu"; hanya membuka sesi, tidak menjawab)
    return jalur_inti(jalur) or jalur == '/api/sesi/buka'


def nyalakan_master():
    """Muat Chat Master dan layani di thread latar proses ini. -> teks status untuk dicetak."""
    if port_menyala(MASTER_PORT):
        return f'PERINGATAN: port {MASTER_PORT} sudah dipakai program lain -> Chat Master TIDAK dinyalakan (tutup program itu, atau set KANTOR_PORT_MASTER)'
    try:
        import chat_master as m
        srv = http.server.ThreadingHTTPServer(('127.0.0.1', MASTER_PORT), m.H)
    except BaseException as e:   # mis. port direbut proses lain di antara cek dan bind
        return f'Chat Master GAGAL menyala di port {MASTER_PORT}: {e!r}'
    _master['modul'] = m
    threading.Thread(target=m.penulis_catatan, name='catatan-bersama', daemon=True).start()
    m.bersihkan_lampiran()
    threading.Thread(target=srv.serve_forever, name='chat-master', daemon=True).start()
    return f'Chat Master jalan di proses ini: port {MASTER_PORT}; tampilan: http://localhost:{PORT}/'


if __name__ == "__main__":
    if '--tanpa-master' not in sys.argv:
        print(nyalakan_master(), flush=True)
    benang = []
    for kelas, alamat in ((http.server.ThreadingHTTPServer, "127.0.0.1"), (Server6, "::1")):
        try:
            t = threading.Thread(target=jalan, args=(kelas, alamat), daemon=True)
            t.start()
            benang.append(t)
        except OSError as e:
            print("gagal mendengar di", alamat, e)
    print(f"Kantor Agen jalan: http://localhost:{PORT}/", flush=True)
    for t in benang:
        t.join()
