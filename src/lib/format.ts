// Menyediakan fungsi pemformatan tanggal, waktu, durasi, dan ukuran file secara konsisten untuk seluruh aplikasi.

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

/**
 * Memformat tanggal ke format Indonesia standar, misalnya "3 Desember 2026".
 */
export function formatIndonesianDate(date: Date): string {
  const day = date.getDate();
  const month = INDONESIAN_MONTHS[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Memformat tanggal menjadi YYYYMMDD untuk penamaan file ekspor.
 */
export function formatDateYYYYMMDD(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

/**
 * Memformat jam ke format Indonesia dengan pemisah titik, misalnya "08.05 WIB".
 */
export function formatIndonesianTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}.${minutes} WIB`;
}

/**
 * Memformat durasi detik menjadi MM:SS (atau HH:MM:SS jika >= 60 menit).
 */
export function formatDurationSeconds(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Memformat angka desimal memakai koma tanpa nol berlebih di belakang.
 */
export function formatDecimalIndonesia(value: number, maxDecimals = 1): string {
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round(value * factor) / factor;
  return rounded.toString().replace('.', ',');
}

/**
 * Memformat ukuran file dalam byte ke KB atau MB format Indonesia.
 */
export function formatFileSize(bytes: number): string {
  if (bytes <= 0) {
    return '0 KB';
  }
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 1) {
    return `${formatDecimalIndonesia(megabytes, 1)} MB`;
  }
  const kilobytes = Math.max(1, Math.round(bytes / 1024));
  return `${kilobytes} KB`;
}
