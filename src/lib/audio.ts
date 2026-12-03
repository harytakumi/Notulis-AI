// Menyediakan logika validasi, perhitungan durasi, dan pemetaan error untuk perekam suara serta file audio.

import {AUDIO_RULES} from '../config';
import {formatDurationSeconds} from './format';

export interface RecorderTimerState {
  formattedElapsed: string;
  remainingSeconds: number;
  shouldAutoStop: boolean;
  shouldAutoChunk: boolean;
}

export interface AudioValidationResult {
  valid: boolean;
  errorMessage: string | null;
}

/**
 * Menghitung status waktu perekam, batas 120 menit, dan jadwal simpan berkala 5 menit.
 */
export function getRecorderTimerState(
  elapsedSeconds: number,
  maxDurationSeconds: number = AUDIO_RULES.maxDurationSeconds,
  autoChunkIntervalSeconds: number = AUDIO_RULES.autoChunkIntervalSeconds
): RecorderTimerState {
  const safeElapsed = Math.max(0, Math.floor(elapsedSeconds));
  const remainingSeconds = Math.max(0, maxDurationSeconds - safeElapsed);
  const shouldAutoStop = safeElapsed >= maxDurationSeconds;
  const shouldAutoChunk = safeElapsed > 0 && safeElapsed % autoChunkIntervalSeconds === 0;

  return {
    formattedElapsed: formatDurationSeconds(safeElapsed),
    remainingSeconds,
    shouldAutoStop,
    shouldAutoChunk,
  };
}

/**
 * Memvalidasi hasil rekaman Blob agar tidak kosong (0 byte).
 */
export function validateRecordedBlob(blob: Blob | null): AudioValidationResult {
  if (!blob || blob.size <= 0) {
    return {
      valid: false,
      errorMessage: AUDIO_RULES.messages.emptyFile,
    };
  }
  return {
    valid: true,
    errorMessage: null,
  };
}

/**
 * Memetakan error akses mikrofon browser menjadi pesan panduan Bahasa Indonesia.
 */
export function mapMicrophoneError(error: unknown): string {
  const errorName =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as {name: unknown}).name)
      : '';

  if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
    return AUDIO_RULES.messages.micBlocked;
  }
  if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
    return AUDIO_RULES.messages.micUnavailable;
  }
  if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
    return 'Mikrofon sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.';
  }
  if (error instanceof Error && /permission|denied|blocked/i.test(error.message)) {
    return AUDIO_RULES.messages.micBlocked;
  }
  return AUDIO_RULES.messages.micUnavailable;
}

/**
 * Memilih format MIME MediaRecorder yang didukung oleh browser pengguna.
 */
export function selectSupportedRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

/**
 * Memvalidasi ekstensi dan ukuran file audio unggahan sebelum dibaca browser.
 */
export function validateAudioFileMeta(file: {name: string; size: number}): AudioValidationResult {
  const trimmedName = file.name.trim();
  const dotIndex = trimmedName.lastIndexOf('.');
  const extension = dotIndex >= 0 ? trimmedName.slice(dotIndex).toLowerCase() : '';

  const isAllowedExtension = (AUDIO_RULES.allowedExtensions as readonly string[]).includes(extension);
  if (!isAllowedExtension) {
    return {
      valid: false,
      errorMessage: AUDIO_RULES.messages.invalidFormat,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      errorMessage: AUDIO_RULES.messages.emptyFile,
    };
  }

  if (file.size > AUDIO_RULES.maxFileSizeBytes) {
    return {
      valid: false,
      errorMessage: AUDIO_RULES.messages.exceedsSize,
    };
  }

  return {
    valid: true,
    errorMessage: null,
  };
}

/**
 * Memvalidasi durasi audio (maksimal 120 menit sesuai BL-01).
 */
export function validateAudioDuration(durationSeconds: number): AudioValidationResult {
  if (Number.isNaN(durationSeconds) || durationSeconds < 0) {
    return {
      valid: false,
      errorMessage: AUDIO_RULES.messages.corruptFile,
    };
  }

  if (Number.isFinite(durationSeconds) && durationSeconds > AUDIO_RULES.maxDurationSeconds) {
    return {
      valid: false,
      errorMessage: AUDIO_RULES.messages.exceedsDuration,
    };
  }

  return {
    valid: true,
    errorMessage: null,
  };
}
