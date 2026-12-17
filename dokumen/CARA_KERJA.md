# Cara kerja Kantor Agen

Baca bagian yang terkait sebelum mengubah kode.

## Gambaran besar

```
~/.claude/projects/*/<sesi>.jsonl   transkrip  \
~/.claude/sessions/<pid>.json       registry    >  sistem.py  ->  server.py :8820  ->  browser
                                                                     |
                                           chat_master.py :8790  <---+  /api/master/*
                                                 |
                                           claude -p (koordinator)  -- SendMessage -->  sesi lain
```

Satu proses Python melayani dua port. Halaman hanya berbicara ke 8820; permintaan chat diteruskan ke 8790 dengan token terpisah yang tidak pernah dikirim ke halaman.

## Data sesi (`sistem.py`)

`kumpulkan(24)` membaca sesi 24 jam terakhir. Transkrip bisa ratusan MB, jadi hanya 8 MB terakhir yang dibaca, lalu dilanjutkan sedikit demi sedikit.

| Status | Arti |
|---|---|
| `jalan` | Sedang bekerja |
| `menunggu` | Gilirannya selesai, menunggu user |
| `diam` | Belum selesai, tapi tidak ada aktivitas lebih dari 150 detik |
| `selesai` | Prosesnya sudah mati menurut registry |

- **Hidup atau mati** ditentukan registry (`sessions/<pid>.json` dan PID-nya), bukan lama diam. Sesi yang sepi berjam-jam tetap tampil selama prosesnya hidup.
- **Tugas** adalah tiap prompt asli dari user. Pesan dari sesi lain dicatat sebagai `[via <nama>] ...`.
- **Subagen** dibaca dari `projects/*/<sesi>/subagents/`, dan dianggap selesai kalau sudah lapor, gilirannya berakhir, atau induknya mati.
- File `.key` di folder sessions tidak pernah dibuka.

## Lead dan fork

Transkrip sesi fork diawali salinan riwayat induknya, jadi `sessionId` di baris pertama adalah id induk. `induk_fork()` memakai itu untuk mengisi `induk`.

- **Head:** Lead yang induknya tidak aktif. Kalau punya anggota, ia mendapat ruang tim.
- **Fork:** Lead yang induknya masih aktif. Ia tampil di bawah kartu Lead-nya dan duduk di ruang timnya.
- **Lewat Lead:** mengklik fork membuka chat Lead-nya.
- Fork dari fork mencatat sesi akar, bukan Lead langsungnya. Betulkan lewat `induk.json` (contoh: `induk.contoh.json`). Berkas itu hanya memengaruhi tampilan.

Nama fork sebaiknya diawali nama Lead, misalnya `Toko Online - Desain`. Awalan itu dibuang di daftar dan label supaya ringkas.

## Chat Master (`chat_master.py`)

Satu proses `claude -p` dengan stream-json yang dibiarkan terbuka. Alatnya dibatasi ke ListAgents, SendMessage, Read, Glob, Grep, dan ToolSearch, jadi ia mengoordinasi dan tidak mengedit apa pun. Proses menyala saat pesan pertama dikirim dan melanjutkan percakapan lama dengan `--resume`.

- Prompt sistem = `MASTER_SISTEM` + `ATURAN_SESI.md`.
- Balasan sesi lain tidak muncul di stdout, jadi `cek_masuk()` mengambilnya dari transkrip Master.
- Blok `**Perlu kamu jawab:**` diubah panel menjadi tombol pilihan; `Saran: **x**` menandai pilihan yang disarankan.
- **Mode kilat** (`Kurir`): proses Haiku yang hanya boleh memakai SendMessage meneruskan pesan persis seperti yang diketik. Isinya dicocokkan, dan panel memberi peringatan kalau berbeda.
- **Saran balasan** dan **label ringkasan** memakai Haiku tanpa alat. Label hanya dibuat untuk sesi yang sedang bekerja, paling banyak 40 kali per jam.

### Dua tampilan chat

Keduanya memakai elemen `#master` yang sama (`index.html`, `tema_teams.css`).

- **Panel kanan** (`body.modeGelembung`): chat CEO di samping kantor. Dibuka lewat foto CEO bulat di kanan bawah, disembunyikan lewat tombol di kepala panel atau Esc. Lebarnya diseret dari tepi kiri (`--lbr-kanan`), dan `ukur()` di `kantor3d.js` menjaga seluruh kantor tetap terlihat.
- **Penuh** (`body.modeChat`): tombol Chat di rel kiri, dengan daftar semua Lead.

### Perlu jawabanmu

`api_perlu()` menggabungkan tiga sumber: dialog yang sedang terbuka (registry `waiting`), pertanyaan di akhir jawaban sesi yang menunggu (dicocokkan dengan pola kata), dan alat yang belum selesai lebih dari 90 detik. Panel hanya memberi tahu dan membuka sesinya. Jawaban izin tetap diberikan user di sesi itu.

### Membuka dan membangunkan sesi

"Buka sesi" dan "Bangunkan" memakai tautan `claude://`, jadi butuh aplikasi desktop Claude.

## Catatan bersama

Selama server jalan, `~/.claude/catatan-bersama.md` diperbarui tiap 15 detik: status, tugas sekarang, arah, dan kalimat terakhir tiap sesi aktif. Chat Master membacanya untuk tahu siapa mengerjakan apa. Catatan tangan ditulis di `catatan-bersama-manual.md` dan ikut ditampilkan. Keduanya tidak pernah masuk repo.

## Kantor 3D (`kantor3d.js`)

Lantai 24 x 16 m, kamera isometrik ortografis. `RUANG_TETAP` berisi ruang yang selalu ada.

- **Ruang tim:** satu per Head yang punya anggota, bergantian di sayap kiri dan kanan, paling banyak 6. Sayap kosong jadi lounge.
- **R. Rapat:** muncul kalau dua Head saling berkirim pesan dalam 4 menit terakhir, atau masih ada orang di dalamnya. Pesan dari Chat Master dan pesan dalam satu tim tidak dihitung.
- **R. QA:** muncul kalau ada sesi tunggal yang namanya mengandung "QA".
- Keduanya punya saklar `TAMPIL_RAPAT` dan `TAMPIL_QA`: `'otomatis'`, `'selalu'`, `'sembunyi'`.
- Denah hanya dibangun ulang kalau daftar ruang berubah. Perabot sejenis digambar sekaligus (instancing) dan dinding dilebur supaya ringan.

## Karakter dan gerak (`karakter3d.js`, `hidup.js`)

Tiap sesi hidup punya satu karakter. Yang bekerja atau bertanya duduk di mejanya. Yang menunggu atau diam **standby** di pantri atau Open Space, dan sesekali mengecek R. Server atau ke toilet. Sesi baru masuk lewat pintu lobi. Saat ada laporan ke CEO, pengirimnya berjalan ke R. CEO.

Figuran (resepsionis, satpam, barista, cleaning service, tamu, pegawai lalu-lalang) bukan sesi dan tidak memengaruhi data. Jumlahnya diatur di `FIGURAN`.

- Peta jalan berupa kotak 15 cm dari semua penghalang. Rute dihitung dengan A* ruang dan waktu terhadap rute orang lain, jadi tidak ada yang bertabrakan.
- Kegiatan tiap orang ditulis sebagai fungsi generator (`function*`). Menambah kebiasaan berarti menambah satu cerita.
- Hati-hati dengan perabot di dekat pintu: lorong yang terlalu sempit membuat ruangan tidak terjangkau. Jalankan `uji/uji_gerak.py` setelah mengubah denah.

### Menambah karakter

1. Siapkan GLB berangka: tinggi 1,35 m, telapak di y 0, menghadap +Z, titik nol di antara telapak.
2. Klip yang dipakai: `idle`, `jalan`, `duduk`, dan klip khusus kalau perlu.
3. Taruh di `model/`, lalu tambah satu baris di `DAFTAR` (`karakter3d.js`).
4. Kegiatannya ditambahkan di `hidup.js`, dan namanya di `NPC` (`overhead.js`).

Contoh yang lengkap: **cleaning service** (`model/kantor_cleaning.glb`, klip `idle`, `jalan_pel`, `ngepel`, mesh `pel` yang hanya tampil saat dipakai). Ceritanya `hidupCleaning` di `hidup.js`: memilih titik yang terlihat dari kamera, menghadap sisi kosong, dan tidak berhenti di pintu.

### Menambah perabot

Taruh GLB di `model/`, daftarkan di `PROP` (`kantor3d.js`), lalu pasang dengan `titikProp(...)`. Benda yang gagal dimuat diganti bentuk kotak sederhana. Beri selisih beberapa milimeter antar permukaan supaya tidak berkedip.

## Label (`overhead.js`)

| Keadaan | Label |
|---|---|
| Bekerja | Nama + `Kerja` + ringkasan tugas |
| Butuh jawaban | Nama + `Tanya` + tanda seru |
| Menunggu atau diam | `<nama> - Standby` |

Label yang bertumpuk digeser ke atas dengan garis penunjuk. Klik label atau karakter untuk membuka chat.

## Avatar

Tanpa gambar, avatar memakai inisial nama. Untuk memberi gambar, taruh PNG di `avatar/pribadi/` (tidak ikut git), lalu tambah baris di `avatar.json`: `"sesi-<uuid>": "avatar/pribadi/nama.png"`. `@master` adalah CEO.

## Keamanan

- Hanya mendengar di 127.0.0.1 dan ::1. Header Host asing ditolak.
- POST wajib memakai Origin halaman sendiri dan token yang berganti tiap server menyala.
- `/berkas` dan `/api/gambar` hanya membaca jenis berkas tertentu di folder yang diizinkan (Documents, lampiran chat, `KANTOR_FOLDER`; gambar juga dari folder data Claude dan folder sementaranya). `/berkas` menolak nama yang terlihat rahasia dan menampilkan HTML tanpa skrip.
- Transkrip sesi memuat isi percakapan. Jangan membuka port ini ke jaringan.

## Uji

| Perintah | Guna |
|---|---|
| `python uji/uji.py` | API, hak akses, Lead/fork, status, data kosong |
| `python uji/uji.py --lihat` | Kantor berisi sesi palsu di http://localhost:18820/ |
| `python uji/uji_gerak.py` | Simulasi gerak: tabrakan, macet, tembus perabot. Butuh `uji.py --lihat` yang sedang jalan, `pip install playwright`, dan Chrome |
