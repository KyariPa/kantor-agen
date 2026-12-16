r"""MULAI Kantor Agen dengan satu perintah: pasang.py (cek kebutuhan) -> server.py (satu proses, port 8820 + 8790) -> buka browser.
  python mulai.py                  (atau klik dua kali mulai.bat)
  python mulai.py --tanpa-browser
  python mulai.py --berhenti       (matikan server yang dinyalakan mulai.py)
Server berjalan di latar dan tetap menyala walau jendela ini ditutup. Kalau 8820 sudah menyala, tidak dinyalakan lagi. Catatan server: server.log."""
import os
import signal
import socket
import subprocess
import sys
import time
import webbrowser

AKAR = os.path.dirname(os.path.abspath(__file__))
LOG, PID = os.path.join(AKAR, 'server.log'), os.path.join(AKAR, 'server.pid')
PORT, PORT_MASTER = 8820, int(os.environ.get('KANTOR_PORT_MASTER', '8790'))
ALAMAT = f'http://localhost:{PORT}/'


def menyala(port):
    try:
        with socket.create_connection(('127.0.0.1', port), timeout=0.5):
            return True
    except OSError:
        return False


def nyalakan():
    if menyala(PORT):
        print(f' - port {PORT} sudah menyala, tidak dinyalakan lagi')
        return True
    lepas = {'creationflags': subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS} if os.name == 'nt' else {'start_new_session': True}
    with open(LOG, 'w', encoding='utf-8') as log:
        p = subprocess.Popen([sys.executable, '-X', 'utf8', 'server.py', str(PORT)], cwd=AKAR, stdout=log, stderr=log, stdin=subprocess.DEVNULL, **lepas)
    for _ in range(120):
        if menyala(PORT):
            with open(PID, 'w') as f:
                f.write(str(p.pid))
            print(f' - server menyala (PID {p.pid})')
            return True
        if p.poll() is not None:
            break
        time.sleep(0.25)
    print(f' - server GAGAL menyala. Isi {LOG}:')
    with open(LOG, encoding='utf-8', errors='replace') as f:
        print(f.read()[-1500:])
    return False


def berhenti():
    try:
        with open(PID) as f:
            pid = int(f.read())
    except (OSError, ValueError):
        print(' - tidak ada catatan PID: server tidak dinyalakan lewat mulai.py')
        return 1
    if menyala(PORT):   # PID lama bisa sudah dipakai program lain: hanya dimatikan selagi port Kantor menyala
        try:
            os.kill(pid, signal.SIGTERM)
            print(f' - server (PID {pid}) dimatikan')
        except OSError as e:
            print(f' - gagal mematikan PID {pid}: {e}')
            return 1
    else:
        print(' - server memang sudah mati')
    os.remove(PID)
    return 0


def main():
    if '--berhenti' in sys.argv:
        return berhenti()
    print('Memeriksa kebutuhan (pasang.py)...')
    if subprocess.run([sys.executable, os.path.join(AKAR, 'pasang.py')]).returncode != 0:
        print('Ada kebutuhan wajib yang kurang; server tetap dicoba dinyalakan.')
    if not nyalakan():
        return 1
    if not menyala(PORT_MASTER):
        print(f' - PERINGATAN: Chat Master (port {PORT_MASTER}) tidak menyala; lihat server.log')
    if '--tanpa-browser' not in sys.argv:
        webbrowser.open(ALAMAT)
    print('Kantor Agen:', ALAMAT)
    return 0


if __name__ == '__main__':
    sys.exit(main())
