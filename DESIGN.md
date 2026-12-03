# DESIGN.md — NotulaAI

Dokumen ini mencatat seluruh keputusan desain yang telah disetujui pengguna dan aturan visual yang dipakai di seluruh aplikasi.

## Keputusan Desain Pengguna

| Aspek | Pilihan Disetujui | Keterangan |
| :--- | :--- | :--- |
| Kesan visual | Formal dan tenang | Memakai font *IBM Plex Sans* (ketebalan 400, 500, 600) lewat `@fontsource/ibm-plex-sans` |
| Warna aksen | Biru (`blue`) | Tombol utama `bg-blue-700` (hover `bg-blue-800`), teks aksen `text-blue-700`, terpilih `border-blue-700 bg-blue-50` |
| Sapaan pengguna | Anda | Semua teks antarmuka memakai Bahasa Indonesia sesuai EYD V dengan sapaan formal "Anda" |
| Susunan halaman | Langkah bertahap | 1. Sumber Suara & Template, 2. Sunting Draf & Transkrip, 3. Ekspor PDF & DOCX |
| Posisi aksi utama | Bar menempel di bawah layar | Memastikan tombol aksi utama selalu terlihat tanpa menggulir di layar 360 x 740 px |
| Gambar | Tanpa gambar | Hanya memakai ikon `lucide-react` seperlunya untuk aksi dan status |

## Token Visual Tetap

- **Latar halaman:** `bg-neutral-50`
- **Permukaan panel/kartu:** `bg-white` dengan sudut `rounded-2xl` (tanpa kartu di dalam kartu, tanpa bayangan pada kartu statis)
- **Input & tombol:** sudut `rounded-xl`, garis tepi `border-neutral-200`, area sentuh minimal 44 x 44 px
- **Badge status:** sudut `rounded-full`, pasangan warna `-800` dan `-50` (hijau `emerald`, merah `red`, amber `amber`, netral `neutral`) selalu disertai ikon dan label teks
- **Bayangan:** hanya untuk elemen melayang seperti bar aksi bawah atau dialog: `shadow-[0_1px_2px_rgba(0,0,0,0.06),0_8px_24px_rgba(0,0,0,0.08)]`
- **Tipografi:** judul halaman `text-2xl`, judul bagian `text-lg`, isi `text-base`, label `text-sm`, angka utama `text-3xl tabular-nums`, teks input minimal `16px`
- **Aksesibilitas:** cincin fokus `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700`, kontras minimal 4,5:1, hormati `motion-reduce:`
