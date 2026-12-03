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

function encodeMonoWavInt16(samples: Int16Array, sampleRate: number): Blob {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  function writeAscii(offset: number, text: string) {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  }

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Format PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(offset, samples[i], true);
    offset += 2;
  }

  return new Blob([buffer], {type: 'audio/wav'});
}

/**
 * Mengompres dan memecah audio di browser menjadi potongan WAV mono 16 kHz (~2,3 MB per 75 detik).
 */
export async function splitAudioIntoWavSegments(blob: Blob, segmentSeconds = 75): Promise<Blob[]> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('Browser tidak mendukung pemrosesan audio Web Audio API.');
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    const targetRate = 16000;
    const srcRate = audioBuffer.sampleRate;
    const numChannels = audioBuffer.numberOfChannels;
    const totalSrcSamples = audioBuffer.length;
    const step = srcRate / targetRate;

    const channelData: Float32Array[] = [];
    for (let c = 0; c < numChannels; c += 1) {
      channelData.push(audioBuffer.getChannelData(c));
    }

    const srcSamplesPerSegment = Math.max(1, Math.floor(segmentSeconds * srcRate));
    const segments: Blob[] = [];

    for (let srcStart = 0; srcStart < totalSrcSamples; srcStart += srcSamplesPerSegment) {
      const srcEnd = Math.min(totalSrcSamples, srcStart + srcSamplesPerSegment);
      const srcSpan = srcEnd - srcStart;
      const outLength = Math.max(1, Math.floor(srcSpan / step));
      const pcm = new Int16Array(outLength);

      for (let i = 0; i < outLength; i += 1) {
        const srcPos = srcStart + i * step;
        const idx0 = Math.min(totalSrcSamples - 1, Math.floor(srcPos));
        const idx1 = Math.min(totalSrcSamples - 1, idx0 + 1);
        const frac = srcPos - idx0;

        let mixed = 0;
        for (let c = 0; c < numChannels; c += 1) {
          const ch = channelData[c];
          mixed += ch[idx0] + (ch[idx1] - ch[idx0]) * frac;
        }
        mixed /= numChannels;

        const clamped = Math.max(-1, Math.min(1, mixed));
        pcm[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
      }

      segments.push(encodeMonoWavInt16(pcm, targetRate));
    }

    return segments;
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

