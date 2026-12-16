r"""PASANG Kantor Agen: cek + pasang otomatis semua yang dibutuhkan.

Dipanggil otomatis:
  * oleh Claude Code tiap sesi dibuka di repo ini (hook SessionStart di .claude/settings.json, mode --diam);
  * oleh mulai.bat / mulai.py sebelum server dinyalakan.
Bisa juga manual:  python pasang.py

Yang dicek / dipasang (hanya pustaka bawaan Python, tidak ada pip):
  1. Python 3.9+.
  2. three.js r160 LOKAL di vendor/three/ (sudah ikut repo). Kalau hilang atau berubah, diunduh ulang dari jsdelivr lalu dicocokkan
     sidik SHA-256 yang dikunci di bawah; tidak cocok = dibuang. Halaman tidak bergantung internet saat dipakai.
  3. Model 3D karakter utama di model/ (ikut repo, hanya diperiksa).
  4. Claude Code CLI (`claude`): dipakai Chat Master, saran balasan, dan label Haiku (hanya diperiksa, tidak dipasang).
  5. Folder data Claude (~/.claude atau CLAUDE_CONFIG_DIR): sumber daftar sesi (hanya diperiksa).
Keluar 0 kalau siap dipakai, 1 kalau ada yang wajib masih kurang.
"""
import hashlib
import os
import shutil
import sys
import urllib.request

AKAR = os.path.dirname(os.path.abspath(__file__))
DIAM = '--diam' in sys.argv
THREE_VERSI = '0.160.0'
THREE = {   # jalur relatif paket three -> SHA-256
    'build/three.module.js': '76dea8151bc9352aef3528b4262e249b2604f62543828328db978d060d61a495',
    'examples/jsm/controls/OrbitControls.js': '5a44a9e86a2a0fb11933eed69bc2cd33c76a496854c1aed6ed776efa87d7b064',
    'examples/jsm/renderers/CSS2DRenderer.js': 'a4f0f79184c043f6b9d2654d8ba051e49a7d631d34e8f437c1804798a68c379f',
    # karakter 3D (GLB) -> pemuat GLTF + utilitas rangka (klon karakter bertulang)
    'examples/jsm/loaders/GLTFLoader.js': 'd073b438e6a07e1359741dd5d6c76c953420cc0d4fd84eb1bdde94315540e6a3',
    'examples/jsm/utils/BufferGeometryUtils.js': '9be041e96308775d00e2695cc607645b9a9b64fd7c0e759dd8f7c00a8d92becb',
    'examples/jsm/utils/SkeletonUtils.js': '83748c5072a5ce96e9d68d8efda908a1f1a06c0b5fd2618edc3e54a361a8fd5b',
}
MODEL_WAJIB = ('kantor_ceo.glb', 'kantor_pegawai.glb')

laporan, kurang = [], []


def lapor(teks, wajib_kurang=False):
    laporan.append(teks)
    if wajib_kurang:
        kurang.append(teks)


def sha(jalur):
    h = hashlib.sha256()
    with open(jalur, 'rb') as f:
        for blok in iter(lambda: f.read(1 << 16), b''):
            h.update(blok)
    return h.hexdigest()


def cek_python():
    if sys.version_info < (3, 9):
        lapor(f'Python {sys.version.split()[0]} terlalu lama, butuh 3.9+', True)


def pasang_three():
    for rel, sidik in THREE.items():
        tuju = os.path.join(AKAR, 'vendor', 'three', *rel.split('/'))
        if os.path.isfile(tuju) and sha(tuju) == sidik:
            continue
        url = f'https://cdn.jsdelivr.net/npm/three@{THREE_VERSI}/{rel}'
        os.makedirs(os.path.dirname(tuju), exist_ok=True)
        sementara = tuju + '.unduh'
        try:
            with urllib.request.urlopen(url, timeout=60) as r, open(sementara, 'wb') as f:
                shutil.copyfileobj(r, f)
            if sha(sementara) != sidik:
                os.remove(sementara)
                lapor(f'three.js {rel}: sidik SHA-256 tidak cocok, berkas dibuang', True)
                continue
            os.replace(sementara, tuju)
            lapor(f'dipasang: three.js {THREE_VERSI} {rel}')
        except Exception as e:
            if os.path.exists(sementara):
                os.remove(sementara)
            lapor(f'three.js {rel} gagal diunduh ({e}); cek internet lalu jalankan lagi: python pasang.py', True)


def cek_model():
    hilang = [m for m in MODEL_WAJIB if not os.path.isfile(os.path.join(AKAR, 'model', m))]
    if hilang:
        lapor(f'model 3D tidak ada: {", ".join(hilang)} (ambil ulang repo: git checkout -- model)', True)


def cek_claude():
    lokal = [os.path.expanduser(os.path.join('~', '.local', 'bin', n)) for n in ('claude.exe', 'claude')]
    if not shutil.which('claude') and not any(os.path.isfile(p) for p in lokal):
        lapor('peringatan: perintah `claude` (Claude Code CLI) tidak ditemukan. Kantor 3D tetap jalan, tapi Chat Master butuh itu: '
              'pasang dari https://code.claude.com/docs/en/setup lalu jalankan `claude` sekali untuk login.')
    elif (shutil.which('claude') or '').lower().endswith(('.cmd', '.bat')) and not any(os.path.isfile(p) for p in lokal):
        lapor('peringatan: `claude` terpasang lewat npm (claude.cmd). Chat Master butuh versi native (claude.exe): '
              'lihat https://code.claude.com/docs/en/setup')
    data = os.path.expanduser(os.environ.get('CLAUDE_CONFIG_DIR') or os.path.join('~', '.claude'))
    if not os.path.isdir(os.path.join(data, 'projects')):
        lapor(f'peringatan: data sesi Claude belum ada di {os.path.join(data, "projects")}; kantor akan kosong sampai Claude Code dipakai.')


def main():
    cek_python()
    pasang_three()
    cek_model()
    cek_claude()
    if DIAM:   # hook SessionStart: hanya bicara kalau ada yang dipasang / kurang
        if laporan:
            print('[Kantor Agen / pasang.py] ' + ' | '.join(laporan))
    else:
        for b in laporan:
            print(' -', b)
        print('SIAP: jalankan mulai.bat (atau python mulai.py) lalu buka http://localhost:8820/' if not kurang
              else f'BELUM SIAP: {len(kurang)} hal wajib masih kurang (lihat di atas).')
    return 1 if kurang else 0


if __name__ == '__main__':
    sys.exit(main())
