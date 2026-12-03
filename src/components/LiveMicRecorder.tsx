// Komponen perekam suara langsung (FT-01) dengan kontrol jeda, lanjut, gelombang suara, dan simpan berkala.

import {useEffect, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Mic, Pause, Play, RotateCcw, Square} from 'lucide-react';
import {APP_CONFIG, AUDIO_RULES} from '../config';
import {
  getRecorderTimerState,
  mapMicrophoneError,
  selectSupportedRecorderMimeType,
  validateRecordedBlob,
} from '../lib/audio';
import {formatDurationSeconds, formatFileSize, formatIndonesianTime} from '../lib/format';

export interface RecordedAudioPayload {
  blob: Blob;
  url: string;
  durationSeconds: number;
  liveTranscript: string;
  mimeType: string;
}

interface LiveMicRecorderProps {
  recordedAudio: RecordedAudioPayload | null;
  onRecordingComplete: (payload: RecordedAudioPayload) => void;
  onResetRecording: () => void;
}

type RecorderStatus = 'idle' | 'recording' | 'paused' | 'completed';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

const BAR_COUNT = 16;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function LiveMicRecorder({
  recordedAudio,
  onRecordingComplete,
  onResetRecording,
}: LiveMicRecorderProps) {
  const [status, setStatus] = useState<RecorderStatus>(recordedAudio ? 'completed' : 'idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    recordedAudio ? recordedAudio.durationSeconds : 0
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [lastSavedLabel, setLastSavedLabel] = useState<string | null>(null);
  const [waveformBars, setWaveformBars] = useState<number[]>(() => Array(BAR_COUNT).fill(16));
  const [finalTranscript, setFinalTranscript] = useState<string>(
    recordedAudio ? recordedAudio.liveTranscript : ''
  );
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [speechSupported] = useState<boolean>(() => getSpeechRecognitionConstructor() !== null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const speechRef = useRef<SpeechRecognitionInstance | null>(null);
  const elapsedRef = useRef<number>(elapsedSeconds);
  const statusRef = useRef<RecorderStatus>(status);
  const finalTranscriptRef = useRef<string>(finalTranscript);

  useEffect(() => {
    elapsedRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    finalTranscriptRef.current = finalTranscript;
  }, [finalTranscript]);

  function stopTimersAndVisualizer() {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (animFrameRef.current !== null) {
      window.cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setWaveformBars(Array(BAR_COUNT).fill(16));
  }

  function stopSpeechRecognition() {
    if (speechRef.current) {
      try {
        speechRef.current.onend = null;
        speechRef.current.stop();
      } catch {
        // Abaikan error saat menghentikan recognition yang sudah berhenti
      }
      speechRef.current = null;
    }
  }

  function releaseMediaResources() {
    stopTimersAndVisualizer();
    stopSpeechRecognition();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
      analyserRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      releaseMediaResources();
    };
  }, []);

  function saveAutoCheckpoint(durationSec: number) {
    try {
      const savedAt = formatIndonesianTime(new Date());
      const existingRaw = window.localStorage.getItem(APP_CONFIG.storageKey);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
      window.localStorage.setItem(
        APP_CONFIG.storageKey,
        JSON.stringify({
          ...existing,
          lastAudioCheckpoint: {
            savedAt,
            durationSeconds: durationSec,
            chunkCount: chunksRef.current.length,
            liveTranscript: finalTranscriptRef.current.trim(),
          },
        })
      );
      setLastSavedLabel(`Tersimpan otomatis pukul ${savedAt}`);
    } catch {
      // Abaikan kegagalan penyimpanan lokal bila kuota browser penuh
    }
  }

  function startWaveformLoop() {
    const analyser = analyserRef.current;
    if (!analyser) {
      return;
    }
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const updateFrame = () => {
      if (statusRef.current !== 'recording') {
        return;
      }
      analyser.getByteFrequencyData(dataArray);
      const step = Math.max(1, Math.floor(dataArray.length / BAR_COUNT));
      const nextBars: number[] = [];
      for (let i = 0; i < BAR_COUNT; i += 1) {
        const value = dataArray[i * step] ?? 0;
        const heightPercent = Math.max(16, Math.min(100, Math.round((value / 255) * 100)));
        nextBars.push(heightPercent);
      }
      setWaveformBars(nextBars);
      animFrameRef.current = window.requestAnimationFrame(updateFrame);
    };

    animFrameRef.current = window.requestAnimationFrame(updateFrame);
  }

  function startSpeechRecognition() {
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      return;
    }
    try {
      const recognition = new RecognitionCtor();
      recognition.lang = 'id-ID';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        let newFinal = '';
        let newInterim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            newFinal += `${text} `;
          } else {
            newInterim += text;
          }
        }
        if (newFinal) {
          setFinalTranscript((prev) => `${prev}${newFinal}`.trimStart());
        }
        setInterimTranscript(newInterim);
      };

      recognition.onerror = () => {
        // Biarkan perekaman audio tetap berjalan meski pengenalan suara sementara gagal
      };

      recognition.onend = () => {
        if (statusRef.current === 'recording') {
          try {
            recognition.start();
          } catch {
            // Abaikan bila restart terlalu cepat
          }
        }
      };

      recognition.start();
      speechRef.current = recognition;
    } catch {
      speechRef.current = null;
    }
  }

  function startDurationInterval() {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
    }
    timerIntervalRef.current = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        const timerState = getRecorderTimerState(next);
        if (timerState.shouldAutoChunk) {
          saveAutoCheckpoint(next);
        }
        if (timerState.shouldAutoStop) {
          setStatusNotice(AUDIO_RULES.messages.exceedsDuration);
          finishRecording();
        }
        return next;
      });
    }, 1000);
  }

  async function startRecording() {
    setErrorMessage(null);
    setStatusNotice(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMessage(AUDIO_RULES.messages.micUnavailable);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      mediaStreamRef.current = stream;

      const mimeType = selectSupportedRecorderMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, {mimeType}) : new MediaRecorder(stream);

      chunksRef.current = [];
      setElapsedSeconds(0);
      elapsedRef.current = 0;
      setFinalTranscript('');
      finalTranscriptRef.current = '';
      setInterimTranscript('');
      setLastSavedLabel(null);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const combinedBlob = new Blob(chunksRef.current, {type: finalMime});
        const validation = validateRecordedBlob(combinedBlob);

        releaseMediaResources();

        if (!validation.valid) {
          setErrorMessage(validation.errorMessage);
          setStatus('idle');
          return;
        }

        const audioUrl = URL.createObjectURL(combinedBlob);
        const combinedTranscript = `${finalTranscriptRef.current} ${interimTranscript}`.trim();
        setInterimTranscript('');
        setStatus('completed');
        onRecordingComplete({
          blob: combinedBlob,
          url: audioUrl,
          durationSeconds: elapsedRef.current,
          liveTranscript: combinedTranscript,
          mimeType: finalMime,
        });
      };

      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        audioContextRef.current = audioCtx;
        analyserRef.current = analyser;
      }

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      statusRef.current = 'recording';
      setStatus('recording');

      startDurationInterval();
      startWaveformLoop();
      startSpeechRecognition();
    } catch (error) {
      releaseMediaResources();
      setStatus('idle');
      setErrorMessage(mapMicrophoneError(error));
    }
  }

  function pauseRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') {
      return;
    }
    recorder.pause();
    statusRef.current = 'paused';
    setStatus('paused');
    stopTimersAndVisualizer();
    stopSpeechRecognition();
    saveAutoCheckpoint(elapsedRef.current);
  }

  function resumeRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'paused') {
      return;
    }
    recorder.resume();
    statusRef.current = 'recording';
    setStatus('recording');
    startDurationInterval();
    startWaveformLoop();
    startSpeechRecognition();
  }

  function finishRecording() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      return;
    }
    statusRef.current = 'completed';
    saveAutoCheckpoint(elapsedRef.current);
    stopTimersAndVisualizer();
    stopSpeechRecognition();
    recorder.stop();
  }

  function handleReset() {
    setErrorMessage(null);
    setStatusNotice(null);
    setElapsedSeconds(0);
    setFinalTranscript('');
    setInterimTranscript('');
    setLastSavedLabel(null);
    setStatus('idle');
    onResetRecording();
  }

  const timerDisplay = formatDurationSeconds(elapsedSeconds);
  const transcriptPreview = `${finalTranscript}${interimTranscript ? ` ${interimTranscript}` : ''}`.trim();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {status === 'idle' && (
            <span className="inline-flex items-center gap-2 rounded-full bg-neutral-100 text-neutral-800 px-3 py-1 text-sm font-medium">
              <Mic className="w-4 h-4" aria-hidden="true" />
              Siap Merekam
            </span>
          )}
          {status === 'recording' && (
            <span className="inline-flex items-center gap-2 rounded-full bg-red-50 text-red-800 px-3 py-1 text-sm font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-red-700" aria-hidden="true" />
              Sedang Merekam
            </span>
          )}
          {status === 'paused' && (
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 text-amber-800 px-3 py-1 text-sm font-medium">
              <Pause className="w-4 h-4" aria-hidden="true" />
              Rekaman Dijeda
            </span>
          )}
          {status === 'completed' && (
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-800 px-3 py-1 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Rekaman Siap
            </span>
          )}
        </div>

        <div className="text-right">
          <p className="text-3xl font-semibold tabular-nums text-neutral-900" aria-live="polite">
            {timerDisplay}
          </p>
          <p className="text-sm text-neutral-600 tabular-nums">
            Maksimal {formatDurationSeconds(AUDIO_RULES.maxDurationSeconds)}
          </p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-red-800"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-sm">
            <p className="font-medium">{errorMessage}</p>
          </div>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-amber-800 text-sm"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{statusNotice}</p>
        </div>
      )}

      {status !== 'completed' && (
        <div
          aria-hidden="true"
          className="h-16 rounded-xl bg-neutral-50 border border-neutral-200 px-4 flex items-center justify-center gap-1.5"
        >
          {waveformBars.map((height, index) => (
            <span
              key={index}
              className={`w-1.5 rounded-full transition-[height] duration-150 ease-out motion-reduce:transition-none ${
                status === 'recording' ? 'bg-blue-700' : 'bg-neutral-300'
              }`}
              style={{height: `${height}%`}}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {status === 'idle' && (
          <button
            type="button"
            onClick={startRecording}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
            Mulai Rekam
          </button>
        )}

        {status === 'recording' && (
          <>
            <button
              type="button"
              onClick={pauseRecording}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
              Jeda
            </button>
            <button
              type="button"
              onClick={finishRecording}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              Selesai Rekam
            </button>
          </>
        )}

        {status === 'paused' && (
          <>
            <button
              type="button"
              onClick={resumeRecording}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Lanjut
            </button>
            <button
              type="button"
              onClick={finishRecording}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              Selesai Rekam
            </button>
          </>
        )}

        {status === 'completed' && recordedAudio && (
          <div className="w-full space-y-3">
            <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-600">
                <span>
                  Durasi: <strong className="text-neutral-900 tabular-nums">{formatDurationSeconds(recordedAudio.durationSeconds)}</strong>
                </span>
                <span>
                  Ukuran: <strong className="text-neutral-900 tabular-nums">{formatFileSize(recordedAudio.blob.size)}</strong>
                </span>
              </div>
              <audio controls src={recordedAudio.url} className="w-full" />
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Rekam Ulang
            </button>
          </div>
        )}
      </div>

      {lastSavedLabel && (
        <p className="text-sm text-neutral-600">{lastSavedLabel}</p>
      )}

      {(status === 'recording' || status === 'paused' || transcriptPreview) && (
        <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-1">
          <p className="text-sm font-medium text-neutral-900">Catatan Suara Langsung</p>
          {transcriptPreview ? (
            <p className="text-sm text-neutral-700 leading-relaxed">{transcriptPreview}</p>
          ) : (
            <p className="text-sm text-neutral-500">
              {speechSupported
                ? 'Ucapkan pembahasan rapat dengan jelas agar teks muncul.'
                : 'Browser Anda tidak mendukung transkrip otomatis. Anda tetap dapat menempelkan transkrip pada tahap berikutnya.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
