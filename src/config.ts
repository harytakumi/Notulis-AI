// Menyimpan seluruh konfigurasi bisnis dari PRD dan keputusan desain aplikasi NotulaAI.

export interface PlaceholderGuideItem {
  tag: string;
  key: 'judul_rapat' | 'tanggal_rapat' | 'daftar_peserta' | 'ringkasan_pembahasan' | 'keputusan_rapat' | 'action_items';
  label: string;
  description: string;
}

export interface WorkflowStepItem {
  id: 1 | 2 | 3;
  title: string;
}

export const APP_CONFIG = {
  name: 'NotulaAI',
  version: 'v0.1',
  storageKey: 'notulaai_session_v1',
} as const;

export const DESIGN_CONFIG = {
  visualTone: 'Formal dan tenang',
  fontFamily: 'IBM Plex Sans',
  accentColor: 'blue',
  pronoun: 'Anda',
  layoutMode: 'Langkah bertahap',
  primaryActionPosition: 'Bar menempel di bawah layar',
  imagePolicy: 'Tanpa gambar',
} as const;

export const AUDIO_RULES = {
  allowedExtensions: ['.mp3', '.wav', '.m4a', '.ogg'] as const,
  allowedMimeTypes: [
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/mp4',
    'audio/m4a',
    'audio/x-m4a',
    'audio/ogg',
  ] as const,
  maxFileSizeBytes: 100 * 1024 * 1024, // 100 MB sesuai BL-01
  maxDurationSeconds: 120 * 60, // 120 menit sesuai BL-01
  autoChunkIntervalSeconds: 5 * 60, // Penyimpanan berkala tiap 5 menit sesuai BL-01
  messages: {
    invalidFormat: 'Format file tidak didukung. Gunakan MP3, WAV, M4A, atau OGG.',
    emptyFile: 'File audio kosong (0 byte). Pilih file rekaman lain yang berisi suara.',
    exceedsSize: 'Ukuran file melebihi batas 100 MB. Kompres atau potong rekaman terlebih dahulu.',
    exceedsDuration: 'Durasi audio melebihi batas maksimal 120 menit.',
    corruptFile: 'File audio tidak dapat dibaca atau rusak. Coba unggah ulang file lain.',
    micBlocked: 'Izin mikrofon diblokir oleh browser. Buka ikon gembok di bilah alamat, izinkan mikrofon, lalu muat ulang halaman.',
    micUnavailable: 'Perangkat mikrofon tidak ditemukan atau browser Anda tidak mendukung perekaman suara.',
  },
} as const;

export const TEMPLATE_RULES = {
  allowedExtensions: ['.docx'] as const,
  maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB sesuai BL-03
  defaultTemplateName: 'default_minutes_template.docx',
  emptyPlaceholderFallback: '-', // BL-03: isi "-" jika data kosong
  messages: {
    invalidFormat: 'Format template tidak didukung. Gunakan file Microsoft Word (.docx).',
    exceedsSize: 'Ukuran file template melebihi batas 10 MB.',
    noTagsFound: 'Tidak ada tag placeholder {{...}} di template ini. Anda dapat menyisipkan hasil di akhir dokumen atau memakai template standar.',
    corruptDocx: 'File .docx tidak dapat dibaca. Pastikan file bukan dokumen terenkripsi atau rusak.',
  },
} as const;

export const DRAFT_RULES = {
  maxTitleLength: 200, // Sesuai Section 11 PRD
  defaultTitleSlug: 'Rapat', // Keputusan 3A untuk nama file saat judul kosong
  exportFilePrefix: 'Notulensi',
} as const;

export const TRANSCRIPT_FILE_RULES = {
  allowedExtensions: ['.txt', '.srt', '.vtt'] as const,
  maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB
  messages: {
    invalidFormat: 'Format file transkrip tidak didukung. Gunakan file TXT, SRT, atau VTT.',
    emptyFile: 'File transkrip kosong atau tidak berisi teks.',
    exceedsSize: 'Ukuran file transkrip melebihi batas 5 MB.',
  },
} as const;

export const PLACEHOLDER_GUIDE: readonly PlaceholderGuideItem[] = [
  {
    tag: '{{judul_rapat}}',
    key: 'judul_rapat',
    label: 'Judul Rapat',
    description: 'Judul atau topik utama rapat',
  },
  {
    tag: '{{tanggal_rapat}}',
    key: 'tanggal_rapat',
    label: 'Tanggal Rapat',
    description: 'Tanggal pelaksanaan rapat',
  },
  {
    tag: '{{daftar_peserta}}',
    key: 'daftar_peserta',
    label: 'Daftar Peserta',
    description: 'Nama atau peran peserta rapat',
  },
  {
    tag: '{{ringkasan_pembahasan}}',
    key: 'ringkasan_pembahasan',
    label: 'Ringkasan Pembahasan',
    description: 'Poin utama diskusi secara berurutan',
  },
  {
    tag: '{{keputusan_rapat}}',
    key: 'keputusan_rapat',
    label: 'Keputusan Rapat',
    description: 'Daftar kesepakatan final rapat',
  },
  {
    tag: '{{action_items}}',
    key: 'action_items',
    label: 'Tindak Lanjut',
    description: 'Daftar tugas, PIC, dan tenggat',
  },
] as const;

export const WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {id: 1, title: 'Suara dan Template'},
  {id: 2, title: 'Sunting Draf'},
  {id: 3, title: 'Ekspor Dokumen'},
] as const;
