# Product Requirements Document — NotulaAI (AI Meeting Minutes & Custom Template PDF Generator)

**Document Version:** 1.0  
**Application Version:** MVP (v0.1)  
**Status:** Ready for Implementation  
**Last Updated:** 3 Desember 2026

---

## 1. Document Information

| Attribute | Details |
| :--- | :--- |
| **Product Name** | NotulaAI `[Proposed Assumption — dapat disesuaikan]` |
| **Product Type** | Responsive Web Application (AI Speech-to-Document & PDF Generator) |
| **Primary Platform** | Modern Desktop & Mobile Web Browser (Chrome, Edge, Safari) |
| **Target MVP Version** | v0.1 (Live Mic & Audio Upload, AI Summarization, DOCX Placeholder Template Injection, Interactive Editor, PDF Export) |
| **PRD Status** | Draft Final (Siap untuk Pengembangan MVP) |

---

## 2. Problem Background

* **Core Problem:** Penyusunan notulensi rapat secara manual membutuhkan konsentrasi tinggi selama diskusi berlangsung dan memakan waktu pasca-rapat untuk merapikan catatan ke dalam format dokumen resmi organisasi (kop surat, tabel keputusan, dan daftar tindak lanjut).
* **Affected Persona:** Sekretaris rapat, Notulis instansi/perusahaan, *Project Manager*, dan koordinator tim operasional.
* **Current Manual Workarounds:** Merekam rapat menggunakan ponsel atau aplikasi *voice recorder*, mendengarkan ulang rekaman secara manual, mengetik transkrip/ringkasan di Microsoft Word sesuai template kantor, lalu menyimpannya sebagai PDF.
* **Consequences of Inaction:** Keterlambatan distribusi risalah rapat (*minutes of meeting*), risiko terlewatnya keputusan penting atau penanggung jawab tugas (*PIC*), serta ketidakkonsistenan tata letak dokumen antar-rapat.

---

## 3. Product Goals & Success Indicators

| Goal ID | Objective | Success Indicator | Target | Measurement Method |
| :--- | :--- | :--- | :--- | :--- |
| **GL-01** | Mempercepat waktu penyusunan notulensi | Waktu dari selesai rapat hingga dokumen PDF siap unduh | $\le 5\text{ menit}$ (untuk rapat $\le 60\text{ menit}$) | Log durasi pemrosesan sistem & waktu sesi pengguna |
| **GL-02** | Menjaga konsistensi tata letak dokumen resmi | Keberhasilan injeksi konten ke template `.docx` pengguna tanpa merusak kop/tabel | $\ge 95\%$ dokumen berhasil ter-render ke PDF | Audit log konversi template-ke-PDF |
| **GL-03** | Memastikan akurasi sebelum distribusi resmi | Pengguna meninjau dan memvalidasi hasil draf sebelum ekspor PDF | $100\%$ ekspor PDF melewati tahap *Preview & Edit* | Tracking *user flow* aplikasi |

---

## 4. Target Users & Roles

* **Notulis / Sekretaris Rapat (Primary User):**
  * **Goals:** Merekam suara rapat secara langsung atau mengunggah file rekaman, menerapkan template `.docx` resmi organisasi, menyunting hasil ringkasan AI jika ada istilah khusus/nama yang keliru, dan mengunduh PDF final yang rapi.
  * **Key Friction Points:** Sulit mencatat sambil berpartisipasi aktif dalam rapat; format dokumen kantor memiliki aturan kop surat dan kolom tanda tangan yang kaku.
* **Peserta / Pimpinan Rapat (Secondary User — Konsumen Output):**
  * **Goals:** Menerima dokumen notulensi berformat PDF yang ringkas, terstruktur, dan mencantumkan keputusan serta *action items* (PIC & tenggat waktu) secara jelas.

---

## 5. Business Logic & Rules

### BL-01: Validasi Input Sumber Suara (Live Mic & Upload Audio)

* **Trigger:** Pengguna memulai sesi rapat baru dengan memilih mode **Rekam Langsung (Live Mic)** atau **Unggah File Audio**.
* **Input:**
  * *Mode Upload:* File audio berformat `.mp3`, `.wav`, `.m4a`, atau `.ogg`.
  * *Mode Live Mic:* Stream audio dari mikrofon browser pengguna.
* **Constraints & Validation Rules:**
  * Ukuran file unggahan maksimal **100 MB** dengan durasi audio maksimal **120 menit** `[Proposed Assumption]`.
  * Untuk *Live Mic*, sistem wajib memvalidasi izin akses mikrofon browser sebelum tombol mulai aktif, serta melakukan *auto-chunking* (penyimpanan berkala setiap 5 menit) agar data suara tidak hilang jika koneksi terputus sementara.
  * Jika file unggahan kosong (0 byte), korup, atau format tidak didukung, sistem menolak proses dan menampilkan pesan kesalahan spesifik.
* **Expected Output:** File audio tervalidasi yang siap masuk ke antrean transkripsi (*Speech-to-Text*).

### BL-02: Transkripsi & Ekstraksi Struktur Notulensi AI

* **Trigger:** Audio rapat selesai direkam atau selesai diunggah, dan pengguna menekan tombol **"Proses Notulensi"**.
* **Input:** File audio tervalidasi + Metadata opsional (Judul Rapat, Tanggal, Daftar Peserta).
* **Processing:**
  1. Mesin *Speech-to-Text (STT)* mengonversi percakapan suara menjadi transkrip mentah (mendukung Bahasa Indonesia dan istilah umum Bahasa Inggris).
  2. Modul LLM mengekstrak transkrip menjadi entitas terstruktur baku:
     * `{{judul_rapat}}`: Judul atau topik utama rapat.
     * `{{tanggal_rapat}}`: Tanggal pelaksanaan rapat.
     * `{{daftar_peserta}}`: Nama/peran peserta yang terdeteksi atau diinput pengguna.
     * `{{ringkasan_pembahasan}}`: Poin-poin utama diskusi secara kronologis/tematis.
     * `{{keputusan_rapat}}`: Daftar kesepakatan final yang diambil.
     * `{{action_items}}`: Daftar tindak lanjut berisi komponen: *Tugas (Task)*, *Penanggung Jawab (PIC)*, dan *Tenggat Waktu (Deadline)*.
* **Expected Output:** Objek data notulensi terstruktur (JSON) yang memuat transkrip mentah dan seluruh variabel komponen notulensi.

### BL-03: Validasi & Pemetaan Template DOCX (`Placeholder Injection`)

* **Trigger:** Pengguna mengunggah file template rapat sebelum atau sesudah proses transkripsi.
* **Input:** File template berformat `.docx` (ukuran maksimal **10 MB**) atau opsi **"Gunakan Template Standar Bawaan"**.
* **Processing:**
  1. Sistem memindai seluruh isi dokumen `.docx` (termasuk *header*, *footer*, paragraf, dan sel tabel) untuk mendeteksi sintaks *placeholder* berpola `{{nama_variabel}}`.
  2. Sistem mencocokkan *placeholder* yang ditemukan dengan kunci data hasil ekstraksi AI (`{{judul_rapat}}`, `{{tanggal_rapat}}`, `{{daftar_peserta}}`, `{{ringkasan_pembahasan}}`, `{{keputusan_rapat}}`, `{{action_items}}`).
  3. **Aturan Fallback:**
     * Jika pengguna tidak mengunggah template, sistem menggunakan template standar bawaan aplikasi (`default_minutes_template.docx`).
     * Jika template yang diunggah valid (`.docx`) namun tidak mengandung satu pun tag `{{...}}`, sistem menampilkan peringatan dan menawarkan pengguna untuk menyisipkan hasil notulensi di bagian akhir dokumen atau beralih ke template bawaan.
     * Jika terdapat *placeholder* di template yang datanya kosong dari percakapan (misal: tidak ada *action items*), sistem mengisinya dengan tanda `"-"` agar tag mentah `{{...}}` tidak tercetak di PDF.
* **Expected Output:** Status pemetaan variabel (daftar *placeholder* yang berhasil terisi vs tidak ditemukan) dan pratinjau dokumen terisi.

### BL-04: Penyuntingan Draf (*Preview & Edit*) & Konversi ke PDF

* **Trigger:** Proses ekstraksi AI dan pemetaan variabel selesai, menampilkan layar editor interaktif kepada pengguna.
* **Input:** Teks hasil ekstraksi AI pada setiap bagian notulensi yang disunting pengguna.
* **Processing:**
  1. Pengguna dapat mengubah teks pada tiap bagian (Judul, Tanggal, Peserta, Ringkasan, Keputusan, maupun baris tabel *Action Items*).
  2. Ketika pengguna menekan **"Export ke PDF"**, sistem menyuntikkan nilai teks terbaru ke dalam salinan `.docx` (mempertahankan gaya huruf, ukuran font, margin, logo/kop surat, dan struktur tabel asli).
  3. Dokumen `.docx` terisi dikonversi secara *server-side* menjadi dokumen `.pdf` (menggunakan *rendering engine* seperti LibreOffice Headless).
* **Constraints:** Nilai *placeholder* mentah (`{{...}}`) dilarang muncul pada dokumen PDF akhir.
* **Expected Output:** File PDF siap unduh dengan penamaan otomatis `Notulensi_[Judul_Rapat]_[YYYYMMDD].pdf`.

---

## 6. Feature Requirements

| Feature Code | Feature Name | Requirement Description | Related Business Logic | Priority | Target Version |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FT-01** | Perekam Suara Langsung (*Live Mic*) | Antarmuka perekam audio di browser dengan indikator durasi berjalan, visualisasi gelombang suara, tombol Jeda (*Pause*), Lanjut (*Resume*), dan Selesai. | BL-01 | Must Have | v0.1 |
| **FT-02** | Unggah File Audio (*Audio Upload*) | Area *drag-and-drop* untuk mengunggah file rekaman `.mp3`, `.wav`, `.m4a`, `.ogg` beserta validasi format dan ukuran file. | BL-01 | Must Have | v0.1 |
| **FT-03** | Unggah & Validasi Template DOCX | Fitur unggah file `.docx` custom beserta daftar panduan tag *placeholder* standar yang dapat disalin pengguna (*copy-paste*) ke dokumen Word mereka, serta tombol unduh contoh template `.docx`. | BL-03 | Must Have | v0.1 |
| **FT-04** | Pemrosesan AI (*Transcribe & Summarize*) | Pipeline otomatis yang mengubah suara menjadi transkrip dan memetakan isinya ke komponen notulensi terstruktur lengkap dengan indikator progres (*loading state*). | BL-02 | Must Have | v0.1 |
| **FT-05** | Editor Draf & Pratinjau Notulensi | Halaman *split-view* atau terstruktur di mana pengguna dapat mengedit setiap bagian hasil notulensi (termasuk menambah/menghapus baris *Action Items*) sebelum ekspor. | BL-04 | Must Have | v0.1 |
| **FT-06** | Generator & Unduh PDF | Tombol ekspor yang menyuntikkan hasil suntingan ke template `.docx` (atau template bawaan) dan menghasilkan file `.pdf` siap unduh. | BL-03, BL-04 | Must Have | v0.1 |
| **FT-07** | Penampil Transkrip Mentah | Panel/tab samping untuk melihat teks transkrip lengkap hasil percakapan sebagai referensi saat pengguna menyunting ringkasan. | BL-02, BL-04 | Should Have | v0.1 |

---

## 7. Main User Flow

```mermaid
flowchart TD
    A[Buka Aplikasi NotulaAI] --> B[Pilih Sumber Input Suara]
    B --> C1[Mode 1: Rekam Langsung Live Mic]
    B --> C2[Mode 2: Upload File Audio]
    C1 --> D[Validasi Audio & Simpan Rekaman]
    C2 --> D
    D --> E{Ingin Menggunakan Template Rapat Sendiri?}
    E -- Ya --> F[Upload File Template .docx]
    E -- Tidak --> G[Gunakan Template Standar Aplikasi]
    F --> H{Validasi File .docx & Placeholder}
    H -- Format Salah --> F
    H -- Valid --> I[Klik Proses Notulensi AI]
    G --> I
    I --> J[AI Transkripsi Suara & Ekstraksi Poin Notulensi]
    J --> K[Tampilkan Layar Preview & Edit Draf]
    K --> L[Pengguna Koreksi Teks / Action Items]
    L --> M[Klik Export ke PDF]
    M --> N[Injeksi Data ke Template & Render PDF]
    N --> O[Unduh File Notulensi .pdf]
```

---

## 8. Acceptance Criteria

| AC ID | Related Feature | Condition | Expected Behavior | Pass Criteria |
| :--- | :--- | :--- | :--- | :--- |
| **AC-01** | FT-01 | Pengguna mengklik tombol "Mulai Rekam" dan mengizinkan mikrofon | Timer berjalan dari `00:00`, indikator rekaman aktif muncul, dan suara terekam hingga tombol "Selesai" diklik. | File audio hasil rekaman berhasil terbentuk dan dapat diputar ulang atau diproses ke AI. |
| **AC-02** | FT-02 | Pengguna mengunggah file `.pdf` atau file audio $>100\text{ MB}$ pada kolom input suara | Sistem menolak unggahan sebelum memproses ke server. | Muncul pesan error yang jelas mengenai format/ukuran file yang diizinkan. |
| **AC-03** | FT-03 | Pengguna mengunggah template `.docx` berisi kop surat dan tag `{{ringkasan_pembahasan}}` | Sistem mendeteksi tag *placeholder* yang tersedia di dalam file. | Daftar tag yang terdeteksi ditampilkan kepada pengguna tanpa mengubah struktur file asli. |
| **AC-04** | FT-04, FT-05 | Proses AI selesai pada rekaman rapat berdurasi 10 menit | Sistem menampilkan draf terstruktur berisi ringkasan, keputusan, dan *action items* pada kolom yang dapat diedit. | Seluruh kolom editor terisi konten yang relevan dari audio dan teks dapat diketik ulang. |
| **AC-05** | FT-05, FT-06 | Pengguna mengubah nama PIC pada editor lalu mengklik "Export ke PDF" | Sistem menghasilkan file `.pdf` yang memuat perubahan terbaru di dalam tata letak template `.docx` pengguna. | File `.pdf` terunduh, kop surat tetap utuh, nama PIC sesuai hasil edit, dan tidak ada tag `{{...}}` tersisa. |

---

## 9. Validation Test Scenarios

| Test ID | Related Req | Skenario Uji | Input Uji | Hasil yang Diharapkan | Tipe Uji |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | FT-02, FT-04, FT-06 | Alur lengkap upload audio dengan template `.docx` custom | File `rapat_mingguan.mp3` (15 mnt) + `template_kantor.docx` dengan 6 *placeholder* lengkap | PDF terunduh dengan kop surat kantor, seluruh 6 *placeholder* terisi rapi sesuai hasil edit | Happy Path |
| **TC-02** | FT-01, FT-06 | Rekam langsung tanpa mengunggah template | Rekaman mikrofon 3 menit, opsi template dibiarkan default | PDF terunduh menggunakan tata letak notulensi standar bawaan aplikasi | Happy Path |
| **TC-03** | FT-03 | Upload template `.docx` yang sebagian *placeholder*-nya tidak dibahas di rapat | Audio rapat tanpa penyebutan tenggat waktu (*deadline*), template memiliki `{{action_items}}` | Kolom yang kosong terisi tanda `"-"`, tidak menampilkan teks mentah `{{action_items}}` di PDF | Boundary |
| **TC-04** | FT-03 | Upload template `.docx` tanpa tag `{{...}}` sama sekali | File `dokumen_biasa.docx` tanpa sintaks *placeholder* | Sistem menampilkan notifikasi peringatan bahwa tag tidak ditemukan & menawarkan opsi *fallback* | Boundary |
| **TC-05** | FT-02 | Upload file audio dengan format tidak valid | File `video_rapat.mp4` atau `catatan.txt` | Unggahan ditolak dengan pesan: *"Format file tidak didukung. Gunakan MP3, WAV, M4A, atau OGG."* | Error |
| **TC-06** | FT-01 | Izin mikrofon ditolak oleh pengguna pada browser | Klik "Mulai Rekam" saat *permission* mikrofon berstatus *Blocked* | Aplikasi tidak *crash* dan menampilkan panduan cara mengaktifkan izin mikrofon di browser | Error |

---

## 10. Constraints & Out of Scope

### Business & Operational Constraints

* **Kualitas Audio:** Akurasi transkripsi bergantung pada kejernihan suara; jarak mikrofon terlalu jauh atau kebisingan tinggi dapat memengaruhi ketepatan nama orang/istilah teknis (dimitigasi melalui fitur *Preview & Edit* `FT-05`).
* **Privasi & Retensi Data:** File audio dan dokumen notulensi bersifat rahasia organisasi; pada versi MVP, file sementara dihapus otomatis dari server setelah sesi selesai atau maksimal 24 jam `[Proposed Assumption]`.

### Technical & Platform Constraints

* **Dukungan Template Custom:** Pada MVP v0.1, template yang diunggah pengguna wajib berformat **`.docx`** (Microsoft Word Open XML) agar manipulasi teks dan konversi PDF berjalan presisi.
* **Browser Compatibility:** Fitur *Live Mic* membutuhkan browser modern yang mendukung Web Audio API / `MediaRecorder` melalui protokol aman (`HTTPS`).

### Explicit Out of Scope (MVP v0.1)

* **Identifikasi Pembicara Otomatis (*Speaker Diarization* Tingkat Lanjut):** Membedakan suara "Pembicara 1, Pembicara 2" secara otomatis belum masuk cakupan v0.1.
* **Integrasi Bot Rapat Online:** Bot yang otomatis bergabung ke Zoom, Google Meet, atau Microsoft Teams.
* **Template Berformat PDF/Gambar Mentah:** Mengunggah file `.pdf` atau hasil *scan* gambar untuk dijadikan template isian langsung.
* **Kolaborasi Real-time Multi-User:** Penyuntingan draf secara bersamaan oleh banyak pengguna seperti Google Docs.

---

## 11. Data Entities & Storage Requirements

### 1. `MeetingSession` (Sesi Rapat)

| Attribute | Data Type | Validation / Rules | Description |
| :--- | :--- | :--- | :--- |
| `session_id` | UUID / String | Primary Key, Wajib | ID unik setiap sesi pembuatan notulensi |
| `input_source` | Enum (`MIC`, `UPLOAD`) | Wajib | Sumber input suara rapat |
| `audio_file_path` | String | Wajib | Lokasi penyimpanan sementara file audio tervalidasi |
| `template_type` | Enum (`DEFAULT`, `CUSTOM_DOCX`) | Wajib | Jenis template yang dipilih pengguna |
| `template_file_path` | String | Nullable (Wajib jika `CUSTOM_DOCX`) | Lokasi file template `.docx` unggahan pengguna |
| `status` | Enum (`RECORDING`, `PROCESSING`, `DRAFT_READY`, `EXPORTED`, `FAILED`) | Wajib | Status alur kerja sesi saat ini |
| `created_at` | Timestamp | Wajib | Waktu sesi dibuat |

### 2. `MinutesDraft` (Konten Notulensi)

| Attribute | Data Type | Validation / Rules | Description |
| :--- | :--- | :--- | :--- |
| `draft_id` | UUID / String | Primary Key, Wajib | ID unik draf notulensi |
| `session_id` | UUID / String | Foreign Key ke `MeetingSession` | Relasi ke sesi rapat |
| `raw_transcript` | Text | Wajib | Teks lengkap hasil *Speech-to-Text* |
| `meeting_title` | String | Max 200 karakter | Hasil ekstraksi / suntingan untuk `{{judul_rapat}}` |
| `meeting_date` | String | Format bebas sesuai suntingan | Hasil ekstraksi / suntingan untuk `{{tanggal_rapat}}` |
| `participants` | Text | Nullable | Daftar peserta untuk `{{daftar_peserta}}` |
| `discussion_summary` | Text | Wajib | Poin ringkasan pembahasan untuk `{{ringkasan_pembahasan}}` |
| `decisions` | Text | Nullable | Daftar keputusan rapat untuk `{{keputusan_rapat}}` |
| `action_items` | JSON Array | Array objek `{task, pic, deadline}` | Daftar tindak lanjut untuk `{{action_items}}` |

---

## 12. Assumptions, Risks & Open Items

* **Assumptions:**
  * `[Proposed Assumption]` Pengguna memiliki akses ke file `.docx` template rapat organisasi mereka dan bersedia menambahkan tag *placeholder* standar (contoh: `{{ringkasan_pembahasan}}`) satu kali pada file template tersebut.
  * `[Proposed Assumption]` Rapat berlangsung mayoritas dalam Bahasa Indonesia (dengan campuran istilah bisnis/teknis Bahasa Inggris).
* **Product & Operational Risks:**
  * **Tag Placeholder Terpotong oleh XML Word:** Pada file `.docx`, Microsoft Word sering memecah satu tag `{{judul_rapat}}` menjadi beberapa *XML runs* (`{{`, `judul_`, `rapat}}`) jika pengguna mengubah format huruf di tengah kata. *Mitigasi:* Gunakan pustaka injeksi template yang mendukung pembersihan *split XML runs* (seperti `docxtpl`).
  * **Perbedaan Font saat Konversi PDF:** Jika template `.docx` menggunakan font khusus yang tidak terpasang di server konversi PDF, tata letak baris bisa bergeser. *Mitigasi:* Sediakan panduan font standar yang didukung atau sematkan (*embed*) paket font umum pada server.
* **Open Items (Dapat Diputuskan Sebelum Rilis v0.2):**
  * Apakah pengguna membutuhkan fitur penyimpanan akun (*User Login*) untuk menyimpan template `.docx` favorit mereka agar tidak perlu mengunggah ulang di setiap rapat?
  * Apakah diperlukan opsi ekspor tambahan dalam format `.docx` selain `.pdf`?

---

## 13. Requirement Traceability Matrix

| Business Logic (BL) | Feature Code (FT) | Acceptance Criteria (AC) | Test Case (TC) |
| :--- | :--- | :--- | :--- |
| **BL-01** (Validasi Input Sumber Suara) | FT-01, FT-02 | AC-01, AC-02 | TC-01, TC-02, TC-05, TC-06 |
| **BL-02** (Transkripsi & Ekstraksi Struktur AI) | FT-04, FT-07 | AC-04 | TC-01, TC-02 |
| **BL-03** (Validasi & Pemetaan Template DOCX) | FT-03, FT-06 | AC-03 | TC-01, TC-03, TC-04 |
| **BL-04** (Penyuntingan Draf & Konversi PDF) | FT-05, FT-06 | AC-04, AC-05 | TC-01, TC-02, TC-03 |