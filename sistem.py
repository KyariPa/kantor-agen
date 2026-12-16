"""SISTEM DATA Kantor Agen (hanya baca).
Isi: pembaca transkrip Claude Code (~/.claude/projects) -> sesi utama (Lead) + subagen: status jalan/menunggu/diam/selesai, tugas sekarang,
riwayat tugas, jejak kerja, kalimat terakhir, estimasi; registry sesi hidup (~/.claude/sessions, sama dengan ListAgents); penyusun catatan bersama.
TIDAK menulis apa pun (catatan-bersama.md ditulis chat_master.py).
Fungsi utama: kumpulkan(jam) -> {'sekarang', 'agen': [...], ...}; susun_catatan() -> teks markdown."""
import json, os, sys, time, glob, re, threading
from datetime import datetime
# folder config Claude Code: ikut CLAUDE_CONFIG_DIR bila diset (sama seperti Claude Code), selain itu ~/.claude
CLAUDE_DIR = os.path.expanduser(os.environ.get('CLAUDE_CONFIG_DIR') or os.path.join('~', '.claude'))
AKAR = os.path.join(CLAUDE_DIR, 'projects')
DIR = os.path.dirname(os.path.abspath(__file__))
DIAM_DETIK = 150  # tanpa aktivitas selama ini & belum lapor = "diam"
# Subagen dianggap SUDAH SELESAI (tidak dihitung hidup) bila: lapor (SubagentHandback), giliran terakhirnya berakhir
# (stop_reason end_turn / toolEndsTurn = keluaran terstruktur subagen workflow), proses sesi induknya sudah mati, atau
# sepi lebih dari SUBAGEN_HABIS_MENIT.
SUBAGEN_HABIS_MENIT = 10
GILIRAN_TENANG_DETIK = 20  # giliran sudah berakhir & sepi selama ini -> selesai (cegah kedip saat subagen dilanjutkan)

_cache = {}  # path -> state parse incremental
_kunci = threading.Lock()


def ts(s):
    try:
        return datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
    except Exception:
        return None


def ringkas_input(nama, inp):
    if not isinstance(inp, dict):
        return ''
    for k in ('description', 'action_summary', 'file_path', 'pattern', 'command', 'query', 'prompt', 'url', 'code', 'text', 'action', 'name', 'skill'):
        v = inp.get(k)
        if isinstance(v, str) and v.strip():
            v = ' '.join(v.split())
            return v[:140]
    return ''


def nama_tool(n):
    if not n:
        return ''
    m = re.match(r'mcp__(.+?)__(.+)', n)
    if m:
        srv = m.group(1)
        if re.match(r'^[0-9a-f-]{20,}$', srv):
            srv = 'mcp'
        return f'{srv}.{m.group(2)}'
    return n


def baca_baru(path):
    st = _cache.get(path)
    ukuran = os.path.getsize(path)
    if st is None or ukuran < st['offset']:
        st = {'offset': 0, 'sisa': b'', 'mulai': None, 'akhir': None, 'tools': 0, 'prompt': '',
              'tool_akhir': '', 'detail_akhir': '', 'teks_akhir': '', 'selesai': False, 'laporan': '',
              'model': '', 'token_keluar': 0, 'giliran_selesai': False}
        _cache[path] = st
    if ukuran == st['offset']:
        return st
    with open(path, 'rb') as f:
        f.seek(st['offset'])
        data = st['sisa'] + f.read()
        st['offset'] = ukuran
    baris = data.split(b'\n')
    st['sisa'] = baris.pop()  # baris terakhir mungkin belum lengkap
    for b in baris:
        if not b.strip():
            continue
        try:
            j = json.loads(b)
        except Exception:
            continue
        t = ts(j.get('timestamp', '')) if j.get('timestamp') else None
        if t:
            if st['mulai'] is None:
                st['mulai'] = t
            st['akhir'] = t
        m = j.get('message') or {}
        c = m.get('content')
        if j.get('type') == 'user':
            # toolEndsTurn = alat terakhir mengakhiri giliran (keluaran terstruktur subagen workflow); pesan user lain
            # (subagen dilanjutkan lewat SendMessage) berarti hidup lagi
            st['giliran_selesai'] = bool(j.get('toolEndsTurn'))
        if j.get('type') == 'user' and not st['prompt']:
            if isinstance(c, str):
                st['prompt'] = c
            elif isinstance(c, list):
                for x in c:
                    if isinstance(x, dict) and x.get('type') == 'text':
                        st['prompt'] = x.get('text', '')
                        break
        if j.get('type') == 'assistant':
            if m.get('model'):
                st['model'] = m['model']
            u = m.get('usage') or {}
            st['token_keluar'] += int(u.get('output_tokens') or 0)
            if isinstance(c, list):
                for x in c:
                    if not isinstance(x, dict):
                        continue
                    if x.get('type') == 'tool_use':
                        nm = x.get('name', '')
                        if nm == 'SubagentHandback':
                            st['selesai'] = True
                            inp = x.get('input') or {}
                            st['laporan'] = str(inp.get('report') or inp.get('message') or inp.get('result') or '')[:4000]
                            continue
                        st['tools'] += 1
                        st['tool_akhir'] = nama_tool(nm)
                        st['detail_akhir'] = ringkas_input(nm, x.get('input'))
                    elif x.get('type') == 'text' and x.get('text', '').strip():
                        st['teks_akhir'] = ' '.join(x['text'].split())[:600]
            if m.get('stop_reason') == 'end_turn' and not st['selesai']:
                st['akhir_giliran'] = True
            st['giliran_selesai'] = m.get('stop_reason') == 'end_turn'
    return st


def judul_sesi(dir_sesi):
    p = os.path.join(dir_sesi, 'custom-title.json')
    try:
        j = json.load(open(p, encoding='utf-8'))
        return j.get('title') or j.get('customTitle') or ''
    except Exception:
        return ''


# Peran agen. Utama: awalan di deskripsi "Dev: ...", "QA: ...", "Tester: ...", "Document: ..." (atau "Doc:").
# Agen lama tanpa awalan -> ditebak dari kata kunci (ditandai otomatis=True).
PERAN = ['Dev', 'QA', 'Tester', 'Document']
ALIAS = {'dev': 'Dev', 'qa': 'QA', 'tester': 'Tester', 'test': 'Tester', 'document': 'Document', 'doc': 'Document',
         'docs': 'Document', 'dokumen': 'Document'}
TEBAK = [  # (regex pada deskripsi, peran) - urutan penting
    (r'^\s*(qa run|qa retest|uji ulang|retest|uji\b|tes\b)', 'Tester'),
    (r'^\s*(test plan|audit|review|inventaris)', 'QA'),
    (r'^\s*(fix|scale|convert|konversi|bangun|build|perbaik|implement|refactor)', 'Dev'),
    (r'(laporan|report|dokumen|document|catat|readme|memory)', 'Document'),
]


def peran_dari(desk):
    # "Dev: x", "Dev - x", "Dev | x", "[Dev] x"
    m = re.match(r'^\s*(?:\[([A-Za-z]+)\]|([A-Za-z]+)\s*[:\-|])\s*(.*)$', desk or '')
    if m:
        m = (m.group(1) or m.group(2), m.group(3))
        if m[0].lower() in ALIAS:
            return ALIAS[m[0].lower()], m[1].strip(), False
    for pola, p in TEBAK:
        if re.search(pola, desk or '', re.I):
            return p, desk, True
    return 'Lain', desk, True


def kunci_jenis(desk):
    # kata pertama deskripsi = jenis kerja (Fix, QA, Test, Scale, Audit, ...)
    w = re.findall(r'[A-Za-z]+', desk or '')
    return w[0].lower() if w else ''


# ═════ SESI UTAMA (pekerjaan langsung tanpa agen) ═════
# Transkrip sesi utama = ~/.claude/projects/<proyek>/<sesi>.jsonl, bisa ratusan MB -> baca EKOR saja (EKOR_AWAL)
# lalu inkremental. Tiap prompt asli user = satu "tugas". Status: jalan / menunggu (giliran user) / diam / selesai (lama sepi).
EKOR_AWAL = 8 * 1024 * 1024
SESI_PULANG_MENIT = 30
_sesi = {}
AWALAN_BUKAN_PROMPT = ('This session is being continued', 'Another Claude session', '[Request interrupted', 'Caveat:')


def teks_isi(c):
    if isinstance(c, str):
        return c
    if isinstance(c, list):
        return ' '.join(x.get('text', '') for x in c if isinstance(x, dict) and x.get('type') == 'text')
    return ''


def ts_awal_file(path):
    try:
        with open(path, 'rb') as f:
            for b in f.read(256 * 1024).split(b'\n')[:400]:
                try:
                    t = json.loads(b).get('timestamp')
                except Exception:
                    continue
                if t:
                    return ts(t)
    except OSError:
        pass
    return None


def baca_sesi(path):
    ukuran = os.path.getsize(path)
    st = _sesi.get(path)
    if st is None or ukuran < st['offset']:
        st = {'offset': max(0, ukuran - EKOR_AWAL), 'sisa': b'', 'buang_baris': ukuran > EKOR_AWAL,
              'sesi_mulai': ts_awal_file(path), 'akhir': None, 'tools': 0, 'tool_akhir': '', 'detail_akhir': '',
              'teks_akhir': '', 'menunggu': False, 'judul': '', 'judul_ai': '', 'cwd': '', 'tugas': [], 'model': '', 'jejak': []}
        _sesi[path] = st
    if ukuran == st['offset']:
        return st
    with open(path, 'rb') as f:
        f.seek(st['offset'])
        data = st['sisa'] + f.read()
        st['offset'] = ukuran
    baris = data.split(b'\n')
    st['sisa'] = baris.pop()
    if st['buang_baris'] and baris:  # mulai baca di tengah file: baris pertama terpotong
        baris.pop(0)
        st['buang_baris'] = False
    for b in baris:
        if not b.strip():
            continue
        try:
            j = json.loads(b)
        except Exception:
            continue
        tp = j.get('type')
        if tp == 'custom-title':
            st['judul'] = j.get('customTitle') or st['judul']
            continue
        if tp == 'ai-title':
            st['judul_ai'] = j.get('aiTitle') or st['judul_ai']
            continue
        if j.get('isSidechain'):
            continue
        t = ts(j['timestamp']) if j.get('timestamp') else None
        if t:
            st['akhir'] = t
        if j.get('cwd'):
            st['cwd'] = j['cwd']
        m = j.get('message') or {}
        c = m.get('content')
        if tp == 'user':
            st['menunggu'] = False
            o = j.get('origin')
            if isinstance(o, dict) and o.get('kind') == 'peer' and \
                    os.path.normcase(os.path.normpath(st['cwd'] or '.')) == os.path.normcase(MASTER_DIR):
                continue  # utk Chat Master, pesan sesi lain = BALASAN, bukan tugas
            if isinstance(o, dict) and o.get('kind') == 'peer':
                # pesan dari sesi lain (mis. tugas diteruskan Chat Master) juga = tugas baru; baris pertama = ringkasannya
                baris1 = next((b.strip() for b in str(o.get('body') or '').split('\n') if b.strip()), '')
                if baris1:
                    st['tugas'].append({'teks': f"[via {str(o.get('name') or 'sesi lain')[:40]}] {baris1}"[:800], 'mulai': t, 'tools': 0})
                    st['tugas'] = st['tugas'][-30:]
                continue
            if isinstance(c, list) and any(isinstance(x, dict) and x.get('type') == 'tool_result' for x in c):
                continue
            teks = teks_isi(c).strip()
            if not teks or j.get('isMeta') or j.get('isCompactSummary') or teks.startswith('<') or teks.startswith(AWALAN_BUKAN_PROMPT):
                continue
            teks = re.sub(r'<pasted_content[^>]*>.*?</pasted_content[^>]*>', '[tempelan]', teks, flags=re.S).strip()
            # pesan dari panel Chat Master: "[Tujuan: X]" + baris lampiran -> ringkas
            teks = re.sub(r'^\[Tujuan: ([^\]\n]{1,80})\]\s*', r'(ke \1) ', teks)
            teks = re.sub(r'\s*\[Lampiran gambar: [^\]\n]+\]', ' [gambar]', teks)
            teks = re.sub(r'\s*\(Buka dengan Read\. Kalau diteruskan[^)]*\)', '', teks).strip()
            st['tugas'].append({'teks': teks[:800], 'mulai': t, 'tools': 0})
            st['tugas'] = st['tugas'][-30:]
        elif tp == 'assistant':
            if m.get('model'):
                st['model'] = m['model']
            st['menunggu'] = m.get('stop_reason') == 'end_turn'
            if isinstance(c, list):
                for x in c:
                    if not isinstance(x, dict):
                        continue
                    if x.get('type') == 'tool_use':
                        st['tools'] += 1
                        if st['tugas']:
                            st['tugas'][-1]['tools'] += 1
                        st['tool_akhir'] = nama_tool(x.get('name', ''))
                        st['detail_akhir'] = ringkas_input(x.get('name', ''), x.get('input'))
                        # jejak kerja terbaru (unik) utk catatan bersama
                        j_ = f"{st['tool_akhir']}: {st['detail_akhir'][:90]}".strip(': ')
                        if j_ and (not st['jejak'] or st['jejak'][-1] != j_):
                            st['jejak'] = (st['jejak'] + [j_])[-6:]
                    elif x.get('type') == 'text' and x.get('text', '').strip():
                        st['teks_akhir'] = ' '.join(x['text'].split())[:600]
    return st


_induk_fork = {}  # path transkrip -> sessionId induk (None kalau bukan fork)


def induk_fork(path, sid):
    # sesi fork (Desktop "fork" / sesi anak) memulai transkripnya dengan salinan riwayat induk: sessionId di baris
    # pertama = sessionId INDUK, bukan nama file. Dipakai /kantor untuk ruangan tim (induk = kepala ruangan).
    if path in _induk_fork:
        return _induk_fork[path]
    induk = None
    try:
        with open(path, 'rb') as f:
            for baris in f.read(16384).split(b'\n')[:6]:
                try:
                    d = json.loads(baris)
                except Exception:
                    continue
                x = d.get('sessionId')
                if isinstance(x, str) and x and x != sid:
                    induk = x
                break
    except OSError:
        return None
    _induk_fork[path] = induk
    return induk


def kumpulkan_sesi(batas, sekarang):
    out = []
    # sesi yang prosesnya TIDAK hidup (registry_hidup) langsung "selesai", walau
    # transkripnya baru sepi < SESI_PULANG_MENIT -> daftar Lead sama dengan ListAgents. Registry tak terbaca = aturan lama.
    try:
        sid_hidup = {x['sid'] for x in registry_hidup() if x['sid']}
    except Exception:
        sid_hidup = None
    for path in glob.glob(os.path.join(AKAR, '*', '*.jsonl')):
        try:
            mt = os.path.getmtime(path)
        except OSError:
            continue
        if mt < batas:
            continue
        try:
            st = baca_sesi(path)
        except Exception:
            continue
        sid = os.path.basename(path)[:-6]
        akhir = st['akhir'] or mt
        idle = sekarang - max(akhir, mt)
        # hidup/mati ditentukan registry: sesi HIDUP tidak pernah 'selesai' walau lama sepi (tetap menunggu/diam);
        # sesi MATI selalu 'selesai'. Tanpa registry: aturan lama (sepi > SESI_PULANG_MENIT).
        if (sid not in sid_hidup) if sid_hidup is not None else idle > SESI_PULANG_MENIT * 60:
            status = 'selesai'
        elif st['menunggu']:
            status = 'menunggu'
        elif idle > DIAM_DETIK:
            status = 'diam'
        else:
            status = 'jalan'
        tg = st['tugas'][-1] if st['tugas'] else None
        mulai = (tg and tg['mulai']) or st['sesi_mulai'] or mt   # durasi = tugas yg sedang dikerjakan
        judul = st['judul'] or st['judul_ai'] or (tg['teks'][:50] if tg else sid[:8])
        is_master = bool(st['cwd']) and os.path.normcase(os.path.normpath(st['cwd'])) == os.path.normcase(MASTER_DIR)
        if is_master:
            judul = 'Chat Master'  # proses koordinator milik server ini (lihat CHAT MASTER); yg lama ditandai di bawah
        riwayat = []
        for i, x in enumerate(st['tugas']):
            berikut = st['tugas'][i + 1]['mulai'] if i + 1 < len(st['tugas']) else akhir
            riwayat.append({'teks': x['teks'][:240], 'mulai': x['mulai'], 'durasi': (berikut or akhir) - (x['mulai'] or akhir), 'tools': x['tools']})
        out.append({
            'id': 'sesi-' + sid, 'deskripsi': judul, 'peran': 'Lead', 'peran_tebakan': False, 'jenis': 'sesi', 'status': status,
            'mulai': mulai, 'akhir': akhir, 'durasi': (akhir if status != 'jalan' else sekarang) - mulai, 'idle': idle,
            'tools': tg['tools'] if tg else 0, 'tool_akhir': st['tool_akhir'], 'detail_akhir': st['detail_akhir'],
            'teks_akhir': st['teks_akhir'], 'prompt': tg['teks'] if tg else '', 'laporan': '',
            'tugas_kini': tg['teks'][:300] if tg else '', 'tugas': list(reversed(riwayat))[:15],
            'sesi': sid[:8], 'judul_sesi': judul, 'proyek': st['cwd'], 'sesi_mulai': st['sesi_mulai'], 'induk': induk_fork(path, sid),
            'model': st['model'], 'token_keluar': 0, 'kunci': 'Lead:', 'jejak': list(st['jejak']),
            **({'master': 'lama'} if is_master else {}),
        })
    # Chat Master yg AKTIF = sesi yg dipakai panel sekarang (MASTER.sesi), atau yg terbaru kalau belum ada.
    # Hanya itu yg dipin di atas daftar; sesi Master lama diberi judul "(lama)".
    ms = [s for s in out if s.get('master')]
    if ms:
        kini = getattr(globals().get('MASTER'), 'sesi', None)
        aktif = next((s for s in ms if s['id'] == 'sesi-' + str(kini)), None) or max(ms, key=lambda s: s['akhir'] or 0)
        for s in ms:
            if s is aktif:
                s['master'] = 'aktif'
            else:
                s['deskripsi'] = s['judul_sesi'] = 'Chat Master (lama)'
    return out


def kumpulkan(jam):
    batas = time.time() - jam * 3600
    hasil = []
    for path in glob.glob(os.path.join(AKAR, '*', '*', 'subagents', 'agent-*.jsonl')) + \
            glob.glob(os.path.join(AKAR, '*', '*', 'subagents', '**', 'agent-*.jsonl'), recursive=True):
        try:
            mt = os.path.getmtime(path)
        except OSError:
            continue
        if mt < batas:
            continue
        hasil.append(path)
    hasil = sorted(set(hasil))
    agen = []
    sekarang = time.time()
    try:
        sid_hidup = {x['sid'] for x in registry_hidup() if x['sid']}
    except Exception:
        sid_hidup = None  # registry tak terbaca -> jangan anggap semua induk mati
    with _kunci:
        for path in hasil:
            try:
                st = baca_baru(path)
            except Exception:
                continue
            id_ = os.path.basename(path)[6:-6]
            meta = {}
            try:
                meta = json.load(open(path[:-6] + '.meta.json', encoding='utf-8'))
            except Exception:
                pass
            dir_sesi = os.path.dirname(os.path.dirname(path))
            mulai = st['mulai'] or os.path.getctime(path)
            akhir = st['akhir'] or os.path.getmtime(path)
            idle = sekarang - max(akhir, os.path.getmtime(path))
            # sesi induk = folder tepat di bawah folder proyek (<AKAR>/<proyek>/<sesi>/subagents/...)
            bagian = os.path.normpath(os.path.relpath(path, AKAR)).split(os.sep)
            induk_mati = sid_hidup is not None and len(bagian) > 1 and bagian[1] not in sid_hidup
            if (st['selesai'] or (st['giliran_selesai'] and idle > GILIRAN_TENANG_DETIK)
                    or (induk_mati and idle > GILIRAN_TENANG_DETIK) or idle > SUBAGEN_HABIS_MENIT * 60):
                status = 'selesai'
            elif idle > DIAM_DETIK:
                status = 'diam'
            else:
                status = 'jalan'
            desk_asli = meta.get('description') or st['prompt'][:60]
            peran, desk, tebakan = peran_dari(desk_asli)
            agen.append({
                'id': id_, 'deskripsi': desk, 'peran': peran, 'peran_tebakan': tebakan, 'jenis': meta.get('agentType', ''), 'status': status,
                'mulai': mulai, 'akhir': akhir, 'durasi': (akhir if status != 'jalan' else sekarang) - mulai,
                'idle': idle, 'tools': st['tools'], 'tool_akhir': st['tool_akhir'], 'detail_akhir': st['detail_akhir'],
                'teks_akhir': st['teks_akhir'], 'prompt': st['prompt'][:1500], 'laporan': st['laporan'],
                'sesi': os.path.basename(dir_sesi)[:8], 'judul_sesi': judul_sesi(dir_sesi), 'induk': bagian[1] if len(bagian) > 1 else None,
                'model': st['model'], 'token_keluar': st['token_keluar'], 'kunci': peran + ':' + kunci_jenis(desk),
            })
        sesi = kumpulkan_sesi(batas, sekarang)
    # estimasi: rata-rata durasi agen selesai dgn peran + kata pertama deskripsi sama; cadangan per peran -> median.
    # Sesi utama (Lead) tak diestimasi.
    selesai = [a for a in agen if a['status'] == 'selesai']
    per = {}
    for a in selesai:
        per.setdefault(a['kunci'], []).append(a['durasi'])
    semua = sorted(a['durasi'] for a in selesai)
    median = semua[len(semua) // 2] if semua else None
    per_peran = {}
    for a in selesai:
        per_peran.setdefault(a['peran'], []).append(a['durasi'])
    for a in agen:
        # urutan: jenis sama (peran + kata pertama) -> peran sama -> median semua
        xs, dasar = per.get(a['kunci']), f"rata-rata agen '{a['kunci']}'"
        if not xs:
            xs, dasar = per_peran.get(a['peran']), f"rata-rata agen {a['peran']}"
        if xs:
            a['estimasi'], a['dasar_estimasi'] = sum(xs) / len(xs), f"{dasar} ({len(xs)})"
        else:
            a['estimasi'], a['dasar_estimasi'] = median, ('median semua agen selesai' if median else '')
    for s in sesi:
        s['estimasi'], s['dasar_estimasi'] = None, ''
    agen += sesi
    agen.sort(key=lambda a: ({'jalan': 0, 'menunggu': 1, 'diam': 2, 'selesai': 3}[a['status']], -a['mulai']))
    return {'sekarang': sekarang, 'agen': agen, 'diam_detik': DIAM_DETIK, 'akar': AKAR, 'peringatan': peringatan_sumber()}


def peringatan_sumber():
    # kosong bukan berarti salah: bedakan "folder tak ada" / "belum ada transkrip sama sekali" dari "tak ada yg jalan"
    if not os.path.isdir(AKAR):
        return (f'Folder transkrip Claude Code tidak ditemukan: {AKAR}. Pastikan Claude Code sudah dipakai di komputer ini; '
                'kalau folder config-nya dipindah, jalankan server dengan CLAUDE_CONFIG_DIR yang sama.')
    if not glob.glob(os.path.join(AKAR, '*', '*.jsonl')):
        return f'Belum ada transkrip sesi di {AKAR}. Jalankan Claude Code sekali, lalu dashboard akan terisi otomatis.'
    return ''


# Folder kerja Chat Master (untuk menandai sesi koordinator).
MASTER_DIR = os.path.join(CLAUDE_DIR, 'kantor-master', 'Master')

# Daftar sesi tujuan utk panel Chat Master: registry Claude Code `<CLAUDE_DIR>/sessions/<pid>.json` berisi nama sesi
# (= nama di ListAgents / SendMessage) + status busy/idle. Hanya `name`, `status`, `cwd`, `pid`, `procStart` yg dibaca;
# file `.key` (token peer) TIDAK pernah dibuka. File milik proses yg sudah mati dilewati.
SESI_REG = os.path.join(CLAUDE_DIR, 'sessions')
_sesi_tujuan = {'waktu': 0, 'data': []}


def proses_hidup(pid, mulai=None):
    try:
        pid = int(pid)
    except (TypeError, ValueError):
        return False
    if os.name == 'nt':  # os.kill(pid, 0) di Windows = TerminateProcess -> jangan dipakai
        import ctypes
        from ctypes import wintypes
        k = ctypes.windll.kernel32
        h = k.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        try:
            kode = wintypes.DWORD()
            if not k.GetExitCodeProcess(h, ctypes.byref(kode)) or kode.value != 259:  # STILL_ACTIVE
                return False
            if mulai:  # PID bisa dipakai ulang proses lain: cocokkan waktu mulai (FILETIME)
                ft = [wintypes.FILETIME() for _ in range(4)]
                if k.GetProcessTimes(h, *[ctypes.byref(x) for x in ft]):
                    c = (ft[0].dwHighDateTime << 32) | ft[0].dwLowDateTime
                    try:
                        return abs(c - int(mulai)) < 10_000_000  # selisih < 1 dtk
                    except ValueError:
                        return True
            return True
        finally:
            k.CloseHandle(h)
    try:
        os.kill(pid, 0)
        return True
    except PermissionError:
        return True
    except OSError:
        return False


def proses_pembantu(cwd):
    # proses `claude -p` milik Kantor (kurir kilat, ringkasan Haiku, saran AI) berjalan di folder
    # kantor-master/<nama> dan ikut terdaftar di registry sesi; tandai supaya tidak muncul sebagai sesi kerja / tujuan chat.
    c = os.path.normcase(os.path.normpath(cwd))
    akar = os.path.normcase(os.path.normpath(os.path.join(CLAUDE_DIR, 'kantor-master')))
    return c != os.path.normcase(os.path.normpath(MASTER_DIR)) and (c == akar or c.startswith(akar + os.sep))


def registry_hidup():
    # sesi Claude yg prosesnya MASIH HIDUP: [{'sid', 'nama', 'status' (sibuk/siap), 'update', 'master'}], cache 5 dtk.
    # Dipakai chip tujuan Chat Master DAN status/nama sesi Lead di daftar sesi (supaya keduanya selalu sama).
    if time.time() - _sesi_tujuan['waktu'] < 5:
        return _sesi_tujuan['data']
    out = []
    for f in glob.glob(os.path.join(SESI_REG, '*.json')):
        try:
            d = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        nama = d.get('name')
        if not isinstance(nama, str) or not nama.strip() or not proses_hidup(d.get('pid'), d.get('procStart')):
            continue
        host = d.get('hostSessionId')
        out.append({'sid': str(d.get('sessionId') or ''), 'nama': nama.strip()[:80],
                    'status': 'sibuk' if d.get('status') == 'busy' else 'siap', 'update': (d.get('updatedAt') or 0) / 1000,
                    # dialog terbuka di sesi itu (AskUserQuestion, izin alat, elicitation MCP...): CLI menulis status
                    # 'waiting' + waitingFor saat dialog muncul, lalu 'busy' begitu dijawab (lihat DIALOG MENUNGGU)
                    'tunggu': (str(d.get('waitingFor') or 'dialog open')[:40]) if d.get('status') == 'waiting' else None,
                    'tunggu_sejak': (d.get('statusUpdatedAt') or d.get('updatedAt') or 0) / 1000,
                    # id sesi di Claude Desktop (bisa beda dari sessionId transkrip, mis. sesudah resume)
                    'host': host if isinstance(host, str) and RE_HOST.match(host) else None,
                    'desktop': d.get('entrypoint') == 'claude-desktop',
                    'master': bool(d.get('cwd')) and os.path.normcase(os.path.normpath(d['cwd'])) == os.path.normcase(MASTER_DIR),
                    'kurir': bool(d.get('cwd')) and proses_pembantu(d['cwd'])})   # kurir kilat, ringkasan Haiku, saran, ping: bukan sesi kerja
    _sesi_tujuan['waktu'], _sesi_tujuan['data'] = time.time(), out
    return out


RE_HOST = re.compile(r'^local_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')


# ═════ CATATAN BERSAMA (disusun di memori saja) ═════
CATATAN_DETIK = 15
CATATAN_MANUAL = os.path.join(CLAUDE_DIR, 'catatan-bersama-manual.md')   # hanya DIBACA (ditulis sesi Claude)

def potong(t, n):
    t = ' '.join((t or '').split())
    return t if len(t) <= n else t[:n - 1] + '…'


def susun_catatan():
    d = kumpulkan(6)
    sekarang = d['sekarang']
    jamf = lambda t: datetime.fromtimestamp(t).strftime('%H:%M') if t else '-'
    sesi = [a for a in d['agen'] if a['peran'] == 'Lead' and a['status'] != 'selesai']
    agen = [a for a in d['agen'] if a['peran'] != 'Lead' and a['status'] != 'selesai']
    out = [f"# Catatan Bersama - update {datetime.fromtimestamp(sekarang).strftime('%d-%m-%Y %H:%M:%S')}",
           '', 'Ditulis otomatis oleh Kantor Agen (chat_master.py) tiap '
           f'{CATATAN_DETIK} dtk selama server jalan. Kalau jam update > 2 menit lalu, server mati -> anggap BASI.',
           'Isi = poin penting tiap sesi Claude utama yang aktif, supaya sesi lain paham konteksnya. Hanya baca; '
           'catatan sendiri tulis ke catatan-bersama-manual.md.', '']
    if not sesi:
        out.append('_Tidak ada sesi utama yang aktif._')
    for s in sesi:
        st_txt = {'jalan': 'sedang kerja', 'menunggu': 'menunggu balasan user', 'diam': 'diam'}.get(s['status'], s['status'])
        out += [f"## {s['deskripsi']}  (sesi {s['sesi']})",
                f"- Status: {st_txt} · folder `{s.get('proyek') or '-'}`",
                f"- Tugas sekarang (sejak {jamf(s['mulai'])}): {potong(s.get('tugas_kini'), 300) or '-'}"]
        lalu = [t for t in (s.get('tugas') or [])[1:4]]
        if lalu:
            out.append('- Arah (tugas sebelumnya, terbaru dulu):')
            out += [f"  - {jamf(t['mulai'])} {potong(t['teks'], 160)}" for t in lalu]
        if s.get('jejak'):
            out.append('- Jejak kerja terakhir: ' + ' → '.join(potong(j, 70) for j in s['jejak'][-4:]))
        if s.get('teks_akhir'):
            out.append(f"- Kalimat terakhir sesi: \"{potong(s['teks_akhir'], 280)}\"")
        anak = [a for a in agen if a['sesi'] == s['sesi']]
        if anak:
            out.append('- Agen yang sedang jalan: ' + '; '.join(f"{a['peran']}: {potong(a['deskripsi'], 50)} ({a['status']})" for a in anak))
        out.append('')
    try:
        manual = re.sub(r'<!--.*?-->', '', open(CATATAN_MANUAL, encoding='utf-8').read(), flags=re.S).strip()  # buang komentar petunjuk
    except OSError:
        manual = ''
    out += ['## Catatan manual (dari catatan-bersama-manual.md)', manual or '_kosong_', '']
    return '\n'.join(out)


