// Aplikasi utama NotulaAI yang mengelola alur langkah bertahap, transkripsi audio AI, penyuntingan draf, dan ekspor dokumen.

import {useEffect, useRef, useState} from 'react';
import {AlertCircle, ArrowLeft, Download, Loader2, Mic, Upload} from 'lucide-react';
import {AudioFileUploader, type UploadedAudioPayload} from './components/AudioFileUploader';
import {DocxTemplateSection, type CustomTemplatePayload} from './components/DocxTemplateSection';
import {DraftEditorPreview} from './components/DraftEditorPreview';
import {ExportDocumentPanel} from './components/ExportDocumentPanel';
import {LiveMicRecorder, type RecordedAudioPayload} from './components/LiveMicRecorder';
import {MetadataTranscriptPanel} from './components/MetadataTranscriptPanel';
import {APP_CONFIG, WORKFLOW_STEPS} from './config';
import {splitAudioIntoWavSegments} from './lib/audio';
import type {NoTagFallbackMode} from './lib/docx';
import {
  buildExportFilename,
  extractCustomHeaderLines,
  generateMinutesPdfBytes,
  injectDraftIntoDocx,
} from './lib/exportDoc';
import {formatDurationSeconds, formatFileSize} from './lib/format';
import type {ActionItem, InputSource, MinutesDraft, TemplateType} from './types/notula';

function triggerBrowserDownload(bytes: Uint8Array, filename: string, mimeType: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

interface TranscribeApiResponse {
  rawTranscript: string;
  meetingTitle: string;
  meetingDate: string;
  participants: string;
  discussionSummary: string;
  decisions: string;
  actionItems: ActionItem[];
  error?: string;
}

export default function App() {
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [inputSource, setInputSource] = useState<InputSource>('MIC');
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudioPayload | null>(null);
  const [uploadedAudio, setUploadedAudio] = useState<UploadedAudioPayload | null>(null);
  const [templateType, setTemplateType] = useState<TemplateType>('DEFAULT');
  const [customTemplate, setCustomTemplate] = useState<CustomTemplatePayload | null>(null);

  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState('');
  const [participants, setParticipants] = useState('');
  const [rawTranscript, setRawTranscript] = useState('');
  const [transcriptEditedManually, setTranscriptEditedManually] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [processError, setProcessError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatusText, setProcessingStatusText] = useState<string | null>(null);
  const [minutesDraft, setMinutesDraft] = useState<MinutesDraft | null>(null);

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [lastExportedFile, setLastExportedFile] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const transcriptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const processErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (recordedAudio?.url) {
        URL.revokeObjectURL(recordedAudio.url);
      }
    };
  }, [recordedAudio]);

  useEffect(() => {
    return () => {
      if (uploadedAudio?.url) {
        URL.revokeObjectURL(uploadedAudio.url);
      }
    };
  }, [uploadedAudio]);

  function handleTranscriptChange(value: string) {
    setRawTranscript(value);
    setTranscriptEditedManually(value.trim().length > 0);
    setTranscriptError(null);
    setProcessError(null);
  }

  function handleRecordingComplete(payload: RecordedAudioPayload) {
    if (recordedAudio?.url) {
      URL.revokeObjectURL(recordedAudio.url);
    }
    setRecordedAudio(payload);
    setProcessError(null);
    setTranscriptError(null);
    if (payload.liveTranscript && !transcriptEditedManually) {
      setRawTranscript(payload.liveTranscript);
    }
  }

  function handleResetRecording() {
    if (recordedAudio?.url) {
      URL.revokeObjectURL(recordedAudio.url);
    }
    setRecordedAudio(null);
    setProcessError(null);
  }

  function handleFileValidated(payload: UploadedAudioPayload) {
    if (uploadedAudio?.url) {
      URL.revokeObjectURL(uploadedAudio.url);
    }
    setUploadedAudio(payload);
    setProcessError(null);
    setTranscriptError(null);
  }

  function handleResetUploadedFile() {
    if (uploadedAudio?.url) {
      URL.revokeObjectURL(uploadedAudio.url);
    }
    setUploadedAudio(null);
    setProcessError(null);
  }

  function handleUpdateFallbackMode(mode: NoTagFallbackMode) {
    setCustomTemplate((prev) => (prev ? {...prev, fallbackMode: mode} : null));
  }

  function persistLatestDraft(draft: MinutesDraft) {
    try {
      const existingRaw = window.localStorage.getItem(APP_CONFIG.storageKey);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      window.localStorage.setItem(
        APP_CONFIG.storageKey,
        JSON.stringify({
          ...existing,
          latestDraft: draft,
        })
      );
    } catch {
      // Abaikan bila kuota penyimpanan browser penuh
    }
  }

  function handleDraftChange(updated: MinutesDraft) {
    setMinutesDraft(updated);
    setLastExportedFile(null);
    persistLatestDraft(updated);
  }

  const hasReadyAudio =
    (inputSource === 'MIC' && recordedAudio !== null) ||
    (inputSource === 'UPLOAD' && uploadedAudio !== null);

  const hasManualTranscript = transcriptEditedManually && rawTranscript.trim().length > 0;
  const hasReadyTemplate =
    templateType === 'DEFAULT' || (templateType === 'CUSTOM_DOCX' && customTemplate !== null);

  const canProcessMinutes = (hasReadyAudio || hasManualTranscript) && hasReadyTemplate && !isProcessing;

  async function parseJsonResponse<T>(response: Response, endpointLabel: string): Promise<T> {
    const rawText = await response.text();
    try {
      return JSON.parse(rawText) as T;
    } catch {
      if (response.status === 413) {
        throw new Error('Ukuran file melebihi batas satu kali kirim. Aplikasi akan mengirim ulang secara bertahap bila dicoba kembali.');
      }
      if (response.status === 502 || response.status === 503 || response.status === 504) {
        throw new Error('Server sedang sibuk atau waktu pemrosesan audio melebihi batas. Coba unggah audio yang lebih ringkas atau ulangi sebentar lagi.');
      }
      if (response.status === 404 && endpointLabel.startsWith('/api/')) {
        throw new Error(
          `Layanan server (${endpointLabel}) belum aktif atau situs belum diperbarui. Pastikan Anda menguji di pratinjau AI Studio, atau deploy ulang ke Netlify lewat Git beserta folder netlify/functions dan variabel GEMINI_API_KEY.`
        );
      }
      const contentType = response.headers.get('content-type') || 'tidak diketahui';
      if (rawText.includes('<div id="root">') || rawText.includes('src="/src/main.tsx"')) {
        throw new Error(
          'Layanan server transkripsi AI tidak aktif di hosting statis ini (server mengembalikan halaman web, bukan JSON). Jalankan aplikasi melalui AI Studio atau hosting Node.js agar transkripsi audio berfungsi.'
        );
      }
      const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const htmlTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
      const plainSnippet = rawText
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      const detailParts = [
        `kode ${response.status}`,
        `rute ${endpointLabel}`,
        `tipe ${contentType}`,
        response.redirected ? 'dialihkan' : '',
        htmlTitle ? `judul "${htmlTitle}"` : '',
        !htmlTitle && plainSnippet ? `isi "${plainSnippet}"` : '',
      ].filter(Boolean);
      throw new Error(`Respons server tidak sesuai format (${detailParts.join(', ')}).`);
    }
  }

  async function uploadAudioInChunks(audioBlob: Blob, fileName: string, mimeType: string): Promise<{uploadId: string; totalChunks: number}> {
    const chunkSize = 512 * 1024; // 512 KB per potongan agar aman di bawah semua batas proxy
    const totalChunks = Math.ceil(audioBlob.size / chunkSize);
    const uploadId = crypto.randomUUID();

    for (let index = 0; index < totalChunks; index += 1) {
      setProcessingStatusText(`Mengunggah audio (${index + 1}/${totalChunks})…`);
      const start = index * chunkSize;
      const end = Math.min(start + chunkSize, audioBlob.size);
      const chunkForm = new FormData();
      chunkForm.append('uploadId', uploadId);
      chunkForm.append('chunkIndex', String(index));
      chunkForm.append('totalChunks', String(totalChunks));
      chunkForm.append('fileName', fileName);
      chunkForm.append('mimeType', mimeType);
      chunkForm.append('chunk', audioBlob.slice(start, end), `${fileName}.part${index}`);

      const chunkRes = await fetch('/api/upload-chunk', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
        },
        body: chunkForm,
      });
      const chunkJson = await parseJsonResponse<{ok?: boolean; error?: string}>(chunkRes, '/api/upload-chunk');
      if (!chunkRes.ok) {
        throw new Error(chunkJson.error || 'Gagal mengunggah potongan file audio.');
      }
    }

    return {uploadId, totalChunks};
  }

  interface HealthResponse {
    ok?: boolean;
    mode?: 'node' | 'netlify';
    maxDirectBytes?: number;
    supportsChunked?: boolean;
  }

  async function detectBackendCapabilities(): Promise<{
    maxDirectBytes: number;
    supportsChunked: boolean;
    mode: 'node' | 'netlify';
  }> {
    const res = await fetch('/api/health', {
      method: 'GET',
      credentials: 'same-origin',
      headers: {Accept: 'application/json'},
      cache: 'no-store',
    });
    const health = await parseJsonResponse<HealthResponse>(res, '/api/health');
    if (!res.ok || !health.ok) {
      throw new Error('Server transkripsi AI belum siap. Muat ulang halaman atau periksa pengaturan server.');
    }
    return {
      mode: health.mode === 'netlify' ? 'netlify' : 'node',
      maxDirectBytes: typeof health.maxDirectBytes === 'number' ? health.maxDirectBytes : 512 * 1024,
      supportsChunked: health.supportsChunked !== false,
    };
  }

  async function transcribeLargeAudioBySegments(audioBlob: Blob): Promise<string> {
    setProcessingStatusText('Mengompres dan memecah audio di browser…');
    const segments = await splitAudioIntoWavSegments(audioBlob, 60);
    const transcripts: string[] = [];

    for (let i = 0; i < segments.length; i += 1) {
      setProcessingStatusText(`Mentranskripsikan bagian ${i + 1}/${segments.length}…`);
      const segForm = new FormData();
      segForm.append('mode', 'transcribe-only');
      segForm.append('audio', segments[i], `bagian_${i + 1}.wav`);

      const segRes = await fetch('/api/transcribe-and-extract', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
        },
        body: segForm,
      });
      const segPayload = await parseJsonResponse<{rawTranscript?: string; error?: string}>(
        segRes,
        '/api/transcribe-and-extract'
      );
      if (!segRes.ok) {
        throw new Error(segPayload.error || `Gagal mentranskripsikan bagian audio ${i + 1}.`);
      }
      if (segPayload.rawTranscript?.trim()) {
        transcripts.push(segPayload.rawTranscript.trim());
      }
    }

    const combined = transcripts.join('\n').trim();
    if (!combined) {
      throw new Error(
        'Tidak ada ucapan yang terdeteksi pada rekaman audio tersebut. Pastikan audio berisi suara yang jelas atau isi transkrip secara manual.'
      );
    }
    return combined;
  }

  async function handleProcessMinutes() {
    if (!canProcessMinutes) {
      return;
    }

    setProcessError(null);
    setTranscriptError(null);
    setIsProcessing(true);
    setProcessingStatusText('Memeriksa koneksi server…');

    const sessionId = `ses-${Date.now()}`;

    try {
      const backend = await detectBackendCapabilities();
      const formData = new FormData();
      formData.append('title', meetingTitle.trim());
      formData.append('date', meetingDate.trim());
      formData.append('participants', participants.trim());

      if (hasManualTranscript) {
        formData.append('transcriptOverride', rawTranscript.trim());
      } else if (inputSource === 'UPLOAD' && uploadedAudio) {
        if (uploadedAudio.file.size > backend.maxDirectBytes) {
          if (!backend.supportsChunked) {
            const segmentedTranscript = await transcribeLargeAudioBySegments(uploadedAudio.file);
            formData.append('transcriptOverride', segmentedTranscript);
          } else {
            const {uploadId, totalChunks} = await uploadAudioInChunks(
              uploadedAudio.file,
              uploadedAudio.file.name,
              uploadedAudio.file.type || 'audio/mp3'
            );
            formData.append('chunkUploadId', uploadId);
            formData.append('totalChunks', String(totalChunks));
            formData.append('chunkFileName', uploadedAudio.file.name);
            formData.append('chunkMimeType', uploadedAudio.file.type || 'audio/mp3');
          }
        } else {
          formData.append('audio', uploadedAudio.file, uploadedAudio.file.name);
        }
      } else if (inputSource === 'MIC' && recordedAudio) {
        const ext = recordedAudio.mimeType.includes('ogg')
          ? 'ogg'
          : recordedAudio.mimeType.includes('mp4')
            ? 'm4a'
            : 'webm';
        const micFileName = `rekaman_rapat.${ext}`;
        if (recordedAudio.blob.size > backend.maxDirectBytes) {
          if (!backend.supportsChunked) {
            const segmentedTranscript = await transcribeLargeAudioBySegments(recordedAudio.blob);
            formData.append('transcriptOverride', segmentedTranscript);
          } else {
            const {uploadId, totalChunks} = await uploadAudioInChunks(
              recordedAudio.blob,
              micFileName,
              recordedAudio.mimeType
            );
            formData.append('chunkUploadId', uploadId);
            formData.append('totalChunks', String(totalChunks));
            formData.append('chunkFileName', micFileName);
            formData.append('chunkMimeType', recordedAudio.mimeType);
          }
        } else {
          formData.append('audio', recordedAudio.blob, micFileName);
        }
      }

      setProcessingStatusText('Mentranskripsikan audio dan menyusun draf notulensi…');

      const response = await fetch('/api/transcribe-and-extract', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
        },
        body: formData,
      });

      const payload = await parseJsonResponse<TranscribeApiResponse>(response, '/api/transcribe-and-extract');
      if (!response.ok) {
        throw new Error(payload.error || 'Gagal memproses audio rapat.');
      }

      const draft: MinutesDraft = {
        draftId: `draft-${Date.now()}`,
        sessionId,
        rawTranscript: payload.rawTranscript,
        meetingTitle: payload.meetingTitle,
        meetingDate: payload.meetingDate,
        participants: payload.participants,
        discussionSummary: payload.discussionSummary,
        decisions: payload.decisions,
        actionItems: payload.actionItems,
      };

      setRawTranscript(payload.rawTranscript);
      setMinutesDraft(draft);
      setLastExportedFile(null);
      setExportError(null);
      persistLatestDraft(draft);
      setActiveStep(2);
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Terjadi gangguan jaringan saat mentranskripsikan audio. Silakan coba lagi.';
      setProcessError(message);
      window.requestAnimationFrame(() => {
        processErrorRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      });
    } finally {
      setIsProcessing(false);
      setProcessingStatusText(null);
    }
  }

  function handleExportPdf() {
    if (!minutesDraft || isExportingPdf) {
      return;
    }

    setExportError(null);
    setIsExportingPdf(true);

    try {
      const sourceBuffer = templateType === 'CUSTOM_DOCX' && customTemplate ? customTemplate.arrayBuffer : null;
      injectDraftIntoDocx(sourceBuffer, minutesDraft, {
        fallbackMode: customTemplate?.fallbackMode,
        detectedTagsCount: customTemplate?.detectedTags.length,
      });

      const customHeaders = sourceBuffer ? extractCustomHeaderLines(sourceBuffer) : [];
      const pdfBytes = generateMinutesPdfBytes(minutesDraft, customHeaders);
      const filename = buildExportFilename(minutesDraft.meetingTitle, 'pdf');

      triggerBrowserDownload(pdfBytes, filename, 'application/pdf');
      setLastExportedFile(filename);
    } catch {
      setExportError('Gagal membuat file PDF. Periksa kembali template .docx atau isi draf Anda.');
    } finally {
      setIsExportingPdf(false);
    }
  }

  function handleExportDocx() {
    if (!minutesDraft || isExportingDocx) {
      return;
    }

    setExportError(null);
    setIsExportingDocx(true);

    try {
      const sourceBuffer = templateType === 'CUSTOM_DOCX' && customTemplate ? customTemplate.arrayBuffer : null;
      const docxBytes = injectDraftIntoDocx(sourceBuffer, minutesDraft, {
        fallbackMode: customTemplate?.fallbackMode,
        detectedTagsCount: customTemplate?.detectedTags.length,
      });
      const filename = buildExportFilename(minutesDraft.meetingTitle, 'docx');

      triggerBrowserDownload(
        docxBytes,
        filename,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      setLastExportedFile(filename);
    } catch {
      setExportError('Gagal menyuntikkan draf ke template .docx. Pastikan file template tidak rusak.');
    } finally {
      setIsExportingDocx(false);
    }
  }

  function getBottomStatusText(): string {
    if (isProcessing) {
      return processingStatusText ?? 'Mentranskripsikan audio dan menyusun draf notulensi…';
    }
    if (!hasReadyAudio && !hasManualTranscript) {
      return inputSource === 'MIC'
        ? 'Rekam suara rapat terlebih dahulu untuk melanjutkan'
        : 'Unggah file audio rapat terlebih dahulu untuk melanjutkan';
    }
    if (!hasReadyTemplate) {
      return 'Unggah file template .docx atau pilih template standar bawaan';
    }
    if (hasManualTranscript) {
      return 'Transkrip teks siap diproses menjadi notulensi';
    }
    if (inputSource === 'MIC' && recordedAudio) {
      return `Rekaman siap ditranskripsi (${formatDurationSeconds(recordedAudio.durationSeconds)}, ${formatFileSize(recordedAudio.blob.size)})`;
    }
    if (inputSource === 'UPLOAD' && uploadedAudio) {
      const durationText =
        uploadedAudio.durationSeconds > 0
          ? `${formatDurationSeconds(uploadedAudio.durationSeconds)}, `
          : '';
      return `Audio siap ditranskripsi (${durationText}${formatFileSize(uploadedAudio.file.size)})`;
    }
    return 'Siap diproses';
  }

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 flex flex-col">
      <header className="bg-white border-b border-neutral-200">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
              {APP_CONFIG.name}
            </h1>
            <span className="rounded-full bg-neutral-100 text-neutral-600 px-3 py-1 text-sm font-medium">
              {APP_CONFIG.version}
            </span>
          </div>

          <nav aria-label="Tahapan penyusunan notulensi" className="flex items-center gap-2 overflow-x-auto">
            {WORKFLOW_STEPS.map((step) => {
              const isCurrent = step.id === activeStep;
              return (
                <div
                  key={step.id}
                  className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap ${
                    isCurrent
                      ? 'bg-blue-50 text-blue-700 border border-blue-700'
                      : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  <span className="tabular-nums">{step.id}.</span>
                  <span>{step.title}</span>
                </div>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 pb-28 space-y-6">
        {activeStep === 1 && (
          <>
            {processError && (
              <div
                ref={processErrorRef}
                role="alert"
                className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-red-800 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-medium">{processError}</p>
              </div>
            )}

            <section className="bg-white rounded-2xl p-6 space-y-6">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-neutral-900">Sumber Suara Rapat</h2>
                <p className="text-base text-neutral-600">
                  Rekam rapat langsung atau unggah rekaman suara Anda.
                </p>
              </div>

              <div role="tablist" aria-label="Pilih sumber suara" className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputSource === 'MIC'}
                  onClick={() => setInputSource('MIC')}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    inputSource === 'MIC'
                      ? 'border-blue-700 bg-blue-50 text-blue-700'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  Rekam Langsung
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={inputSource === 'UPLOAD'}
                  onClick={() => setInputSource('UPLOAD')}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    inputSource === 'UPLOAD'
                      ? 'border-blue-700 bg-blue-50 text-blue-700'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  Unggah File Audio
                </button>
              </div>

              {inputSource === 'MIC' ? (
                <LiveMicRecorder
                  recordedAudio={recordedAudio}
                  onRecordingComplete={handleRecordingComplete}
                  onResetRecording={handleResetRecording}
                />
              ) : (
                <AudioFileUploader
                  uploadedAudio={uploadedAudio}
                  onFileValidated={handleFileValidated}
                  onResetFile={handleResetUploadedFile}
                />
              )}
            </section>

            <DocxTemplateSection
              templateType={templateType}
              customTemplate={customTemplate}
              onSelectTemplateType={setTemplateType}
              onCustomTemplateValidated={setCustomTemplate}
              onUpdateFallbackMode={handleUpdateFallbackMode}
              onClearCustomTemplate={() => setCustomTemplate(null)}
            />

            <MetadataTranscriptPanel
              inputSource={inputSource}
              meetingTitle={meetingTitle}
              meetingDate={meetingDate}
              participants={participants}
              rawTranscript={rawTranscript}
              transcriptError={transcriptError}
              transcriptInputRef={transcriptInputRef}
              onChangeTitle={setMeetingTitle}
              onChangeDate={setMeetingDate}
              onChangeParticipants={setParticipants}
              onChangeTranscript={handleTranscriptChange}
            />
          </>
        )}

        {activeStep === 2 && minutesDraft && (
          <DraftEditorPreview
            draft={minutesDraft}
            templateType={templateType}
            customTemplateName={customTemplate?.fileName ?? null}
            onChangeDraft={handleDraftChange}
          />
        )}

        {activeStep === 3 && minutesDraft && (
          <ExportDocumentPanel
            draft={minutesDraft}
            templateType={templateType}
            customTemplateName={customTemplate?.fileName ?? null}
            isExportingPdf={isExportingPdf}
            isExportingDocx={isExportingDocx}
            lastExportedFile={lastExportedFile}
            exportError={exportError}
            onExportPdf={handleExportPdf}
            onExportDocx={handleExportDocx}
          />
        )}
      </main>

      <footer className="fixed bottom-0 inset-x-0 bg-white border-t border-neutral-200 shadow-[0_1px_2px_rgba(0,0,0,0.06),0_8px_24px_rgba(0,0,0,0.08)]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          {activeStep === 1 && (
            <>
              <p className="text-sm text-neutral-600">{getBottomStatusText()}</p>
              <button
                type="button"
                disabled={!canProcessMinutes}
                onClick={() => void handleProcessMinutes()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {isProcessing && (
                  <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                )}
                {isProcessing ? 'Mentranskripsi…' : 'Proses Notulensi'}
              </button>
            </>
          )}

          {activeStep === 2 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveStep(1);
                  window.scrollTo({top: 0, behavior: 'smooth'});
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Kembali
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveStep(3);
                  window.scrollTo({top: 0, behavior: 'smooth'});
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Lanjut ke Ekspor
              </button>
            </>
          )}

          {activeStep === 3 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveStep(2);
                  window.scrollTo({top: 0, behavior: 'smooth'});
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Kembali ke Editor
              </button>
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleExportPdf}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                {isExportingPdf ? 'Membuat PDF…' : 'Export ke PDF'}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
