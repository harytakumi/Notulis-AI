// Komponen input metadata rapat opsional, teks transkrip, dan impor file TXT/SRT/VTT (FT-04).

import {useRef, useState, type ChangeEvent, type RefObject} from 'react';
import {AlertCircle, FileText, Upload} from 'lucide-react';
import {DRAFT_RULES, TRANSCRIPT_FILE_RULES} from '../config';
import {
  parseTranscriptFileContent,
  SAMPLE_MEETING_TRANSCRIPT,
  validateTranscriptFileMeta,
} from '../lib/extractor';
import type {InputSource} from '../types/notula';

interface MetadataTranscriptPanelProps {
  inputSource: InputSource;
  meetingTitle: string;
  meetingDate: string;
  participants: string;
  rawTranscript: string;
  transcriptError: string | null;
  transcriptInputRef: RefObject<HTMLTextAreaElement | null>;
  onChangeTitle: (value: string) => void;
  onChangeDate: (value: string) => void;
  onChangeParticipants: (value: string) => void;
  onChangeTranscript: (value: string) => void;
}

export function MetadataTranscriptPanel({
  inputSource,
  meetingTitle,
  meetingDate,
  participants,
  rawTranscript,
  transcriptError,
  transcriptInputRef,
  onChangeTitle,
  onChangeDate,
  onChangeParticipants,
  onChangeTranscript,
}: MetadataTranscriptPanelProps) {
  const [importError, setImportError] = useState<string | null>(null);
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleApplySample() {
    setImportError(null);
    setImportedFileName(null);
    onChangeTranscript(SAMPLE_MEETING_TRANSCRIPT);
  }

  async function handleTranscriptFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setImportError(null);
    setImportedFileName(null);

    const validation = validateTranscriptFileMeta(file);
    if (!validation.valid) {
      setImportError(validation.errorMessage);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      window.requestAnimationFrame(() => {
        transcriptInputRef.current?.focus();
      });
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseTranscriptFileContent(text, file.name);
      if (!parsed) {
        setImportError(TRANSCRIPT_FILE_RULES.messages.emptyFile);
        return;
      }
      onChangeTranscript(parsed);
      setImportedFileName(file.name);
    } catch {
      setImportError('File transkrip tidak dapat dibaca. Pastikan file berformat teks UTF-8.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  const activeError = importError ?? transcriptError;

  return (
    <section className="bg-white rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-neutral-900">Informasi Rapat dan Transkrip</h2>
          <p className="text-base text-neutral-600">
            Lengkapi judul, peserta, atau tempel dan impor teks transkrip bila tersedia.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            id="transcript-file-input"
            name="transcriptFile"
            type="file"
            accept=".txt,.srt,.vtt,text/plain"
            onChange={(e) => void handleTranscriptFileChange(e)}
            className="sr-only"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Impor File Transkrip
          </button>

          <button
            type="button"
            onClick={handleApplySample}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-blue-700 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            Gunakan Contoh Transkrip
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="meta-meeting-title" className="block text-sm font-medium text-neutral-900">
            Judul Rapat (Opsional)
          </label>
          <input
            id="meta-meeting-title"
            name="meetingTitle"
            type="text"
            maxLength={DRAFT_RULES.maxTitleLength}
            value={meetingTitle}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Contoh: Rapat Evaluasi Mingguan"
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          />
          <p className="text-sm text-neutral-600">Maksimal 200 karakter.</p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="meta-meeting-date" className="block text-sm font-medium text-neutral-900">
            Tanggal Rapat (Opsional)
          </label>
          <input
            id="meta-meeting-date"
            name="meetingDate"
            type="text"
            value={meetingDate}
            onChange={(e) => onChangeDate(e.target.value)}
            placeholder="Contoh: 3 Desember 2026"
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          />
          <p className="text-sm text-neutral-600">Kosongkan untuk memakai tanggal hari ini.</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="meta-participants" className="block text-sm font-medium text-neutral-900">
          Daftar Peserta (Opsional)
        </label>
        <input
          id="meta-participants"
          name="participants"
          type="text"
          value={participants}
          onChange={(e) => onChangeParticipants(e.target.value)}
          placeholder="Contoh: Rina, Dimas, Tari, Hendra"
          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="raw-transcript-input" className="block text-sm font-medium text-neutral-900">
            Teks Transkrip Rapat
          </label>
          {importedFileName && (
            <span className="rounded-full bg-emerald-50 text-emerald-800 px-3 py-0.5 text-sm font-medium">
              Diimpor: {importedFileName}
            </span>
          )}
        </div>
        <textarea
          ref={transcriptInputRef}
          id="raw-transcript-input"
          name="rawTranscript"
          rows={5}
          aria-invalid={Boolean(activeError)}
          value={rawTranscript}
          onChange={(e) => {
            setImportError(null);
            onChangeTranscript(e.target.value);
          }}
          placeholder={
            inputSource === 'MIC'
              ? 'Biarkan kosong agar rekaman suara ditranskripsikan otomatis oleh AI, atau lengkapi teks secara manual.'
              : 'Biarkan kosong agar file audio ditranskripsikan otomatis oleh AI, atau tempel dan impor file TXT/SRT/VTT.'
          }
          className={`w-full px-3 py-2.5 rounded-xl border bg-white text-base text-neutral-900 placeholder:text-neutral-500 leading-relaxed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            activeError ? 'border-red-300' : 'border-neutral-200'
          }`}
        />

        {activeError ? (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2.5 text-red-800 text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-medium">{activeError}</p>
          </div>
        ) : (
          <p className="text-sm text-neutral-600">
            Kosongkan bila ingin ditranskripsikan otomatis dari audio Anda. Mendukung impor TXT, SRT, atau VTT.
          </p>
        )}
      </div>
    </section>
  );
}
