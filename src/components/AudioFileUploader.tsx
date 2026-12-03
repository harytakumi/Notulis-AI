// Komponen unggah file audio (FT-02) dengan area seret-lepas serta validasi format, ukuran, dan durasi.

import {useRef, useState, type ChangeEvent, type DragEvent} from 'react';
import {AlertCircle, CheckCircle2, FileAudio, RotateCcw, Upload} from 'lucide-react';
import {validateAudioDuration, validateAudioFileMeta} from '../lib/audio';
import {formatDurationSeconds, formatFileSize} from '../lib/format';

export interface UploadedAudioPayload {
  file: File;
  url: string;
  durationSeconds: number;
}

interface AudioFileUploaderProps {
  uploadedAudio: UploadedAudioPayload | null;
  onFileValidated: (payload: UploadedAudioPayload) => void;
  onResetFile: () => void;
}

export function AudioFileUploader({
  uploadedAudio,
  onFileValidated,
  onResetFile,
}: AudioFileUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dropZoneRef = useRef<HTMLDivElement | null>(null);

  function focusErrorTarget() {
    window.requestAnimationFrame(() => {
      dropZoneRef.current?.focus();
    });
  }

  function readAudioDuration(url: string): Promise<number> {
    return new Promise((resolve, reject) => {
      const probe = document.createElement('audio');
      probe.preload = 'metadata';

      probe.onloadedmetadata = () => {
        const rawDuration = probe.duration;
        probe.src = '';
        resolve(Number.isFinite(rawDuration) ? Math.round(rawDuration) : 0);
      };

      probe.onerror = () => {
        probe.src = '';
        reject(new Error('Audio metadata unreadable'));
      };

      probe.src = url;
    });
  }

  async function processSelectedFile(file: File) {
    setErrorMessage(null);

    const metaValidation = validateAudioFileMeta(file);
    if (!metaValidation.valid) {
      setErrorMessage(metaValidation.errorMessage);
      focusErrorTarget();
      return;
    }

    setIsValidating(true);
    const objectUrl = URL.createObjectURL(file);

    try {
      const durationSeconds = await readAudioDuration(objectUrl);
      const durationValidation = validateAudioDuration(durationSeconds);
      if (!durationValidation.valid) {
        URL.revokeObjectURL(objectUrl);
        setErrorMessage(durationValidation.errorMessage);
        focusErrorTarget();
        return;
      }

      onFileValidated({
        file,
        url: objectUrl,
        durationSeconds,
      });
    } catch {
      URL.revokeObjectURL(objectUrl);
      setErrorMessage('File audio tidak dapat dibaca atau rusak. Coba unggah ulang file lain.');
      focusErrorTarget();
    } finally {
      setIsValidating(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDragging) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  }

  function handleReset() {
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onResetFile();
  }

  if (uploadedAudio) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-800 px-3 py-1 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            File Siap
          </span>
          <span className="text-sm text-neutral-600 tabular-nums">
            {formatFileSize(uploadedAudio.file.size)}
            {uploadedAudio.durationSeconds > 0
              ? ` | ${formatDurationSeconds(uploadedAudio.durationSeconds)}`
              : ''}
          </span>
        </div>

        <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-3">
          <div className="flex items-center gap-3">
            <FileAudio className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <p className="text-base font-medium text-neutral-900 break-all">
              {uploadedAudio.file.name}
            </p>
          </div>
          <audio controls src={uploadedAudio.url} className="w-full" />
          <p className="text-sm text-neutral-600">
            Audio siap ditranskripsikan otomatis saat Anda menekan tombol Proses Notulensi.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Ganti File
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        ref={dropZoneRef}
        tabIndex={-1}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border border-dashed p-6 text-center space-y-3 transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
          isDragging
            ? 'border-blue-700 bg-blue-50'
            : errorMessage
              ? 'border-red-300 bg-red-50/40'
              : 'border-neutral-300 bg-neutral-50'
        }`}
      >
        <div className="flex justify-center">
          <Upload className="w-6 h-6 text-neutral-500" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="audio-file-input"
            className="block text-base font-medium text-neutral-900"
          >
            Seret file rekaman ke area ini
          </label>
          <p className="text-sm text-neutral-600">
            Format MP3, WAV, M4A, atau OGG maksimal 100 MB.
          </p>
        </div>

        <input
          ref={fileInputRef}
          id="audio-file-input"
          name="audioFile"
          type="file"
          accept=".mp3,.wav,.m4a,.ogg,audio/*"
          onChange={handleFileChange}
          className="sr-only"
        />

        <div className="pt-1">
          <button
            type="button"
            disabled={isValidating}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            {isValidating ? 'Memeriksa…' : 'Pilih File Audio'}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-red-800 text-sm"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-medium">{errorMessage}</p>
        </div>
      )}
    </div>
  );
}
