# PRODUCT.md - NotulaAI

Dokumen ini merangkum daftar fitur dari PRD NotulaAI beserta prioritas, ketergantungan, status pengerjaan, dan hal-hal yang perlu diputuskan sebelum pengembangan dimulai.

## Daftar Fitur (dari PRD)

| Kode | Nama Fitur | Prioritas | Ketergantungan | Status |
| :--- | :--- | :--- | :--- | :--- |
| FT-01 | Perekam Suara Langsung (*Live Mic*) | Must Have | Tidak ada | Selesai |
| FT-02 | Unggah File Audio (*Audio Upload*) | Must Have | Tidak ada | Selesai |
| FT-03 | Unggah & Validasi Template DOCX | Must Have | Tidak ada | Selesai |
| FT-04 | Pemrosesan Notulensi (*Transcribe & Summarize*) | Must Have | FT-01 atau FT-02 | Selesai |
| FT-05 | Editor Draf & Pratinjau Notulensi | Must Have | FT-04 | Selesai |
| FT-07 | Penampil Transkrip Mentah | Should Have | FT-04, FT-05 | Selesai |
| FT-06 | Generator & Unduh PDF | Must Have | FT-03, FT-05 | Selesai |

## Keputusan Tahap 1 dan Iterasi (Sudah Disetujui)

1. **Pemrosesan AI Audio ke Notulensi (`FT-04` / `BL-02`) - Disetujui Pengguna:**
   - Sesuai permintaan dan izin pengguna pada tahap iterasi ("saya bolehkan deh" dan fokus MVP mengubah audio menjadi teks), file audio dari unggahan (`FT-02`) maupun rekaman langsung (`FT-01`) dikirim ke server Express (`/api/transcribe-and-extract`) untuk ditranskripsikan otomatis menggunakan Gemini API (`gemini-3.5-transcribe`) dan diekstrak menjadi notulensi terstruktur (`gemini-4-hydrogen`).
   - Kotak transkrip teks di halaman awal bersifat opsional sebagai cadangan atau masukan manual (termasuk unggah `.txt`, `.srt`, `.vtt`).
   - Ekstraksi menghasilkan `{{judul_rapat}}`, `{{tanggal_rapat}}`, `{{daftar_peserta}}`, `{{ringkasan_pembahasan}}`, `{{keputusan_rapat}}`, dan `{{action_items}}`.
2. **Pengganti Konversi DOCX ke PDF (`FT-06` / `BL-04`) — Pilihan 2A:**
   - Penyuntikan teks ke tag `{{...}}` dilakukan di browser pada salinan file `.docx` asli milik pengguna.
   - Aplikasi menyediakan tombol **Unduh PDF** (dibuat langsung di browser) dan tombol **Unduh DOCX Terisi** agar kop surat serta tabel asli Word tetap terjaga.
3. **Format `{{action_items}}`, Tanggal, dan Penamaan File (`BL-03` & `BL-04`) — Pilihan 3A:**
   - `{{action_items}}` diisi sebagai daftar berpoin (`Tugas - PIC - Tenggat`).
   - Tanggal bawaan memakai tanggal hari ini dengan format Indonesia (contoh: `3 Desember 2026`).
   - Jika judul rapat kosong, nama file unduhan menjadi `Notulensi_Rapat_[YYYYMMDD].pdf`.

## Hal yang Masih Perlu Disesuaikan Saat Spec Fitur
- Teks pesan validasi detail untuk batas file 100 MB, durasi 120 menit, file korup/0 byte, template `.docx` > 10 MB, dan panduan izin mikrofon yang diblokir akan dirinci saat penulisan spec fitur terkait.

## Keputusan Desain yang Belum Diisi (Tahap 2)
Kolom di Profil Proyek masih kosong dan akan ditanyakan pada Tahap 2 setelah pertanyaan Tahap 1 selesai dijawab:
- Kesan visual
- Warna aksen
- Sapaan untuk pengguna
- Susunan halaman dan posisi aksi utama
