r"""UJI SERVER + MODE CONTOH (tanpa menyentuh data Claude aslimu; hanya pustaka bawaan Python).
  python uji/uji.py            uji API, hak akses, dan terusan Chat Master memakai sesi palsu, lalu berhenti
  python uji/uji.py --lihat    nyalakan Kantor berisi sesi palsu di http://localhost:18820/ (Ctrl+C untuk berhenti)
Server dijalankan di port 18820 + 18790 dengan CLAUDE_CONFIG_DIR sementara. Claude tidak dipanggil (tidak memakai kuota)."""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

AKAR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, PORT_M = 18820, 18790
ASAL = f'http://localhost:{PORT}'

# (nama, Lead-nya, 'kerja' | 'tunggu', tugas, kalimat terakhir)
SESI = [
    ('Toko Online', None, 'kerja', 'Bikin halaman checkout yang lebih simpel', 'Formulir alamat sudah jadi, lanjut ke ongkir.'),
    ('Toko Online - Desain', 'Toko Online', 'kerja', 'Rapikan kartu produk di ponsel', 'Jarak antar kartu sedang disamakan.'),
    ('Toko Online - Pembayaran', 'Toko Online', 'kerja', 'Pasang metode transfer bank', 'Menguji notifikasi pembayaran.'),
    ('Toko Online - Tes', 'Toko Online', 'tunggu', 'Tes alur belanja dari awal', 'Semua langkah lolos, laporan sudah dikirim.'),
    ('Aplikasi Kasir', None, 'kerja', 'Perbaiki struk yang terpotong', 'Penyebabnya lebar kertas, sedang diperbaiki.'),
    ('Aplikasi Kasir - Laporan', 'Aplikasi Kasir', 'kerja', 'Buat laporan penjualan harian', 'Grafik per jam hampir selesai.'),
    ('Aplikasi Kasir - Stok', 'Aplikasi Kasir', 'tunggu', 'Sinkronkan stok dua cabang', 'Stok kedua cabang sudah sama.'),
    ('Blog Pribadi', None, 'tunggu', 'Tulis artikel tentang kopi', 'Drafnya siap. Mau judul A atau B?'),
    ('Skrip Cadangan', None, 'kerja', 'Cadangkan foto tiap malam', 'Menulis jadwalnya.'),
    ('Belajar Python', None, 'tunggu', 'Jelaskan apa itu dekorator', 'Contohnya sudah kutulis di atas.'),
]


def buat_data(folder):
    """Folder config Claude tiruan: projects/<proyek>/<sesi>.jsonl + sessions/<pid>.json (pid = proses uji ini, jadi dianggap hidup)."""
    proyek, reg = os.path.join(folder, 'projects', 'contoh'), os.path.join(folder, 'sessions')
    os.makedirs(proyek)
    os.makedirs(reg)
    kini, ids = datetime.now(timezone.utc), {n: str(uuid.uuid5(uuid.NAMESPACE_DNS, n)) for n, *_ in SESI}
    cap = lambda dtk: (kini - timedelta(seconds=dtk)).isoformat().replace('+00:00', 'Z')
    for i, (nama, lead, status, tugas, akhir) in enumerate(SESI):
        sid = ids[nama]
        baris = []
        if lead:   # fork: transkripnya diawali salinan riwayat Lead, jadi sessionId baris pertama = sessionId Lead
            baris.append({'type': 'system', 'sessionId': ids[lead], 'timestamp': cap(900)})
        baris += [
            {'type': 'custom-title', 'customTitle': nama, 'sessionId': sid},
            {'type': 'user', 'sessionId': sid, 'cwd': os.path.join(folder, 'proyek'), 'timestamp': cap(400 - i), 'message': {'role': 'user', 'content': tugas}},
            {'type': 'assistant', 'sessionId': sid, 'cwd': os.path.join(folder, 'proyek'), 'timestamp': cap(20),
             'message': {'role': 'assistant', 'model': 'contoh', 'stop_reason': 'end_turn' if status == 'tunggu' else 'tool_use',
                         'content': [{'type': 'text', 'text': akhir}] + ([] if status == 'tunggu' else [{'type': 'tool_use', 'id': 'x', 'name': 'Edit', 'input': {'file_path': 'contoh.txt'}}])}}]
        with open(os.path.join(proyek, sid + '.jsonl'), 'w', encoding='utf-8') as f:
            f.write(''.join(json.dumps(b) + '\n' for b in baris))
        with open(os.path.join(reg, f'{i}.json'), 'w', encoding='utf-8') as f:
            json.dump({'sessionId': sid, 'name': nama, 'pid': os.getpid(), 'status': 'idle' if status == 'tunggu' else 'busy',
                       'updatedAt': time.time() * 1000, 'cwd': os.path.join(folder, 'proyek')}, f)
    return ids


def minta(jalur, data=None, **kepala):
    rq = urllib.request.Request(ASAL + jalur, data=data, headers={k.replace('_', '-'): v for k, v in kepala.items()})
    try:
        with urllib.request.urlopen(rq, timeout=20) as r:
            return r.status, r.read().decode('utf-8', 'replace'), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace'), e.headers


def periksa(folder, ids):
    hasil = []
    cek = lambda nama, ok, info='': hasil.append(bool(ok)) or print(('LULUS  ' if ok else 'GAGAL  ') + nama, '' if ok else info)
    k, isi, _ = minta('/')
    cek('halaman utama', k == 200 and 'Kantor Agen' in isi, k)
    for b in ('/kantor3d.js', '/karakter3d.js', '/hidup.js', '/overhead.js', '/tema_teams.css', '/favicon.svg', '/vendor/three/build/three.module.js',
              '/model/kantor_ceo.glb', '/model/kantor_pegawai.glb', '/avatar/ceo.png', '/avatar.json'):
        cek('berkas ' + b, minta(b)[0] == 200)
    d = json.loads(minta('/api/sesi')[1])
    agen = {a['deskripsi']: a for a in d['agen']}
    cek('semua sesi contoh terbaca', set(agen) == set(ids), sorted(agen))
    cek('fork mengenali Lead-nya', all(agen[n]['induk'] == (ids[l] if l else None) for n, l, *_ in SESI))
    cek('status kerja / menunggu', all(agen[n]['status'] == ('jalan' if s == 'kerja' else 'menunggu') for n, _, s, *_ in SESI), {n: a['status'] for n, a in agen.items()})
    cek('catatan bersama', 'Toko Online' in minta('/api/catatan')[1])
    k, isi, _ = minta('/api/master/sesi')
    cek('Chat Master: daftar tujuan', k == 200 and len(json.loads(isi)['sesi']) == len(SESI), isi[:200])
    k, isi, _ = minta('/api/master/perlu')
    cek('perlu jawabanmu: pertanyaan ditemukan', any(x['nama'] == 'Blog Pribadi' for x in json.loads(isi)['item']), isi[:200])
    cek('riwayat satu sesi', 'dekorator' in minta('/api/master/riwayat?nama=Belajar%20Python')[1])
    js = minta('/master.js')[1]
    token = js.split("let TOKEN_MASTER = '")[1].split("'")[0]
    cek('token halaman terpasang', len(token) > 20 and '__TOKEN' not in js)
    cek('POST tanpa token ditolak', minta('/api/master/kirim', b'{"teks":"x"}')[0] == 403)
    cek('POST dari situs lain ditolak', minta('/api/master/kirim', b'{"teks":"x"}', X_Token=token, Origin='https://contoh.com')[0] == 403)
    cek('POST bertoken sampai ke Chat Master (teks kosong = 400)', minta('/api/master/kirim', b'{"teks":""}', X_Token=token, Origin=ASAL)[0] == 400)
    cek('Host asing ditolak', minta('/api/sesi', Host='contoh.com')[0] == 403)
    for b in ('/server.py', '/chat_master.py', '/.git/config', '/.claude/settings.json', '/../server.py', '/server.log', '/induk.json'):
        cek('tidak disajikan: ' + b, minta(b)[0] == 404, minta(b)[0])
    for b in (os.path.join(AKAR, 'server.py'), os.path.join(folder, 'sessions', '0.json'), 'C:/Windows/win.ini', '/etc/passwd', os.path.join(os.path.expanduser('~'), '.ssh', 'id_rsa')):
        cek('tidak bisa dibuka dari chat: ' + os.path.basename(b), minta('/berkas?jalur=' + urllib.request.quote(b))[0] == 404)
    bawaan = [f for a, _, fs in os.walk(AKAR) if '.git' not in a.split(os.sep) for f in fs if f.startswith('catatan-bersama') or f in ('riwayat.jsonl', 'sesi.json')]
    cek('repo tidak membawa catatan bersama / riwayat chat', not bawaan, bawaan)
    cek('riwayat Chat Master mulai kosong', json.loads(minta('/api/master?sejak=0')[1])['ev'] == [])
    cek('catatan-bersama.md ditulis', os.path.isfile(os.path.join(folder, 'catatan-bersama.md')))
    print(f'\n{sum(hasil)} dari {len(hasil)} lulus')
    return 0 if all(hasil) else 1


def main():
    for p in (PORT, PORT_M):
        with socket.socket() as s:
            if s.connect_ex(('127.0.0.1', p)) == 0:
                return print(f'Port {p} sedang dipakai; uji dibatalkan.') or 1
    folder = tempfile.mkdtemp(prefix='kantor-uji-')
    srv = None
    try:
        ids = buat_data(folder)
        env = {**os.environ, 'CLAUDE_CONFIG_DIR': folder, 'KANTOR_PORT_MASTER': str(PORT_M), 'KANTOR_HAIKU': 'mati', 'PYTHONUTF8': '1', 'PYTHONDONTWRITEBYTECODE': '1'}
        srv = subprocess.Popen([sys.executable, 'server.py', str(PORT)], cwd=AKAR, env=env)
        for _ in range(80):
            with socket.socket() as s:
                if s.connect_ex(('127.0.0.1', PORT)) == 0:
                    break
            time.sleep(0.25)
        time.sleep(1)
        if '--lihat' in sys.argv:
            print(f'Kantor contoh: {ASAL}/   (Ctrl+C untuk berhenti)', flush=True)
            while srv.poll() is None:   # jaga sesi tetap "baru saja aktif"
                time.sleep(60)
                for f in os.listdir(os.path.join(folder, 'projects', 'contoh')):
                    os.utime(os.path.join(folder, 'projects', 'contoh', f))
            return 1
        return periksa(folder, ids)
    except KeyboardInterrupt:
        return 0
    finally:
        if srv:
            srv.terminate()
            srv.wait(10)
        shutil.rmtree(folder, ignore_errors=True)


if __name__ == '__main__':
    sys.exit(main())
