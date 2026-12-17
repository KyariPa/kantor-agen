# Kantor Agen

Kantor 3D di browser untuk semua sesi Claude Code di komputermu. Tiap sesi jadi satu pegawai: yang bekerja duduk di mejanya, yang menunggu pergi ke pantri, dan yang butuh jawabanmu diberi tanda seru. Kamu bisa mengobrol dengan semuanya dari satu tempat.

![Kantor Agen](dokumen/kantor_terang.jpg)

*Nama sesi di semua gambar hanya contoh.*

## Yang bisa dilakukan

- **Melihat semua sesi sekaligus:** siapa yang bekerja, apa yang dikerjakan, dan siapa yang menunggu.
- **Chat lewat CEO.** CEO adalah Chat Master, sesi Claude yang merapikan permintaanmu, meneruskannya ke sesi yang tepat, lalu merangkum jawabannya.
- **Panel chat di samping kantor,** bisa disembunyikan dan diatur lebarnya.
- **Chat per sesi,** lengkap dengan riwayatnya. Mode kilat mengirim pesanmu apa adanya.
- **Lead dan fork.** Sesi yang punya fork mendapat ruang tim sendiri. Fork dihubungi lewat Lead-nya.
- **Perlu jawabanmu.** Pertanyaan dan dialog izin dari semua sesi terkumpul di satu daftar, dengan tombol untuk membuka sesinya.
- **Kantor yang hidup.** Pegawai lapor ke ruang CEO, dua Lead yang saling berkirim pesan bertemu di ruang rapat, ada satpam, barista, cleaning service, resepsionis, dan tamu.
- **Catatan bersama** yang merangkum pekerjaan tiap sesi, supaya sesi lain paham konteksnya.
- Gambar dan berkas di chat bisa diklik. Ada tema terang dan gelap.

| Chat bergaya Teams | Tema gelap |
|---|---|
| ![Chat](dokumen/chat.jpg) | ![Tema gelap](dokumen/kantor_gelap.jpg) |

## Pasang

Paling gampang, kirim ini ke Claude Code:

> Clone https://github.com/KyariPa/kantor-agen.git, baca CLAUDE.md di dalamnya, lalu pasang dan jalankan.

Atau manual, butuh Python 3.9+ dan Claude Code yang sudah login:

```powershell
git clone https://github.com/KyariPa/kantor-agen.git
```

```powershell
cd kantor-agen
```

```powershell
python mulai.py
```

Lalu buka http://localhost:8820/. Langkah lengkap, pengaturan, dan solusi kendala ada di **[PANDUAN_PASANG.md](PANDUAN_PASANG.md)**.

**Setelah terpasang, buat satu sesi khusus bernama "Maintenance - Kantor V2"** di folder repo ini. Sesi itu yang mengurus setup, kendala, dan permintaan fitur baru. [Caranya di sini](PANDUAN_PASANG.md#3-buat-sesi-maintenance---kantor-v2).

## Data dan kuota

- Semua berjalan di komputermu. Server hanya mendengar di `localhost`, dan transkrip Claude Code hanya dibaca.
- Repo ini tidak membawa catatan atau riwayat siapa pun; tiap pemasangan mulai dari kosong.
- Melihat kantor tidak memakai kuota. Yang memakai kuota akun Claude-mu: Chat Master (bawaan Opus), mode kilat, saran balasan, dan label ringkasan (Haiku). [Cara menghematnya](PANDUAN_PASANG.md#pengaturan-opsional).
- Yang dipakai adalah akun Claude di komputer itu. Kalau variabel `ANTHROPIC_API_KEY` terpasang, Claude Code mendahulukannya, jadi pemakaian masuk ke API key itu dan bukan ke kuota langganan.
- Kantor membaca format data internal Claude Code, yang bisa berubah di versi mendatang.

## Dokumen

- [PANDUAN_PASANG.md](PANDUAN_PASANG.md): pasang, pengaturan, kendala
- [dokumen/CARA_KERJA.md](dokumen/CARA_KERJA.md): cara kerja tiap sistem dan cara menambah fitur
- [ATURAN_SESI.md](ATURAN_SESI.md): aturan komunikasi antar sesi
- [CLAUDE.md](CLAUDE.md): petunjuk untuk Claude

Dibuat dan diuji di Windows 11. Mac dan Linux belum diuji.

## Lisensi

Bebas dipakai, diubah, dan dibagikan, asal pemberitahuan lisensinya tetap disertakan. **Tidak boleh dijual.** Lengkapnya di [LICENSE](LICENSE) (MIT dengan Commons Clause).

## Komponen pihak ketiga

[three.js](https://threejs.org/) r160 (MIT, `vendor/three/LICENSE`) dan fon Nunito (OFL, `vendor/OFL-Nunito.txt`). Sebagian model 3D dibuat dengan bantuan Tripo lalu dirapikan di Blender. Proyek ini tidak berafiliasi dengan Anthropic atau Microsoft.
