// Server Express untuk melayani aplikasi Vite/SPA, unggahan audio bertahap, serta transkripsi dan ekstraksi notulensi berbasis Gemini API.

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {GoogleGenAI, Type} from '@google/genai';
import express, {type NextFunction, type Request, type Response} from 'express';
import multer from 'multer';

const PORT = Number(process.env.PORT) || 3000;
const MAX_AUDIO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB sesuai BL-01
const MAX_CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // Batas potongan di bawah limit proxy
const MAX_TOTAL_CHUNKS = 250; // Mendukung potongan 512 KB hingga > 100 MB
const INLINE_AUDIO_LIMIT_BYTES = 15 * 1024 * 1024; // Batas aman inlineData sebelum memakai Files API
const MAX_TITLE_LENGTH = 200;
const CHUNK_TEMP_DIR = path.join(os.tmpdir(), 'notula-audio-chunks');
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.webm']);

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
];

function formatIndonesianDate(date: Date): string {
  return `${date.getDate()} ${INDONESIAN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function getGeminiClient(apiVersion?: 'v1' | 'v1beta'): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? {apiVersion} : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveSafeAudioMimeType(originalName: string, reportedMime: string): string {
  const ext = path.extname(originalName).toLowerCase();
  if (ext === '.mp3') return 'audio/mp3';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.webm') return 'audio/webm';
  if (reportedMime.startsWith('audio/')) return reportedMime.split(';')[0];
  return 'audio/mp3';
}

function isAllowedAudioMeta(originalName: string, mimeType: string): boolean {
  const ext = path.extname(originalName).toLowerCase();
  const isMimeAudio = mimeType.startsWith('audio/') || mimeType === 'application/ogg';
  return ALLOWED_EXTENSIONS.has(ext) || isMimeAudio;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, os.tmpdir());
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.audio';
      cb(null, `notula-${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: {
    fileSize: MAX_AUDIO_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    if (isAllowedAudioMeta(file.originalname, file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('INVALID_AUDIO_FORMAT'));
    }
  },
});

const chunkUpload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => {
      try {
        await fs.mkdir(CHUNK_TEMP_DIR, {recursive: true});
        cb(null, CHUNK_TEMP_DIR);
      } catch (err) {
        cb(err as Error, CHUNK_TEMP_DIR);
      }
    },
    filename: (_req, _file, cb) => {
      cb(null, `raw-${crypto.randomUUID()}.part`);
    },
  }),
  limits: {
    fileSize: MAX_CHUNK_SIZE_BYTES,
  },
});

function isModelNotFoundOrUnsupported(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const lower = err.message.toLowerCase();
  return (
    lower.includes('not_found') ||
    lower.includes('"code":404') ||
    lower.includes('is not found for api version') ||
    lower.includes('is not supported for generatecontent')
  );
}

async function runTranscriptionWithModel(
  ai: GoogleGenAI,
  model: string,
  filePath: string,
  fileSize: number,
  mimeType: string
): Promise<string> {
  const promptText =
    'Transkripsikan seluruh percakapan dalam rekaman audio rapat ini secara lengkap dan akurat dalam Bahasa Indonesia (pertahankan istilah bisnis atau teknis Bahasa Inggris apa adanya). Jika audio hanya berisi hening atau tidak ada ucapan manusia sama sekali, kembalikan string kosong tanpa keterangan tambahan. Kembalikan hanya teks transkrip rapat tanpa komentar pembuka atau penutup.';

  if (fileSize <= INLINE_AUDIO_LIMIT_BYTES) {
    const buffer = await fs.readFile(filePath);
    const base64Audio = buffer.toString('base64');
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
          {text: promptText},
        ],
      },
    });
    return (response.text ?? '').trim();
  }

  const uploaded = await ai.files.upload({
    file: filePath,
    config: {mimeType},
  });

  try {
    let activeFile = uploaded;
    let attempts = 0;
    while (activeFile.state === 'PROCESSING' && attempts < 45 && activeFile.name) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      activeFile = await ai.files.get({name: activeFile.name});
      attempts += 1;
    }

    if (activeFile.state === 'FAILED') {
      throw new Error('AUDIO_FILE_PROCESSING_FAILED');
    }

    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            fileData: {
              fileUri: activeFile.uri,
              mimeType,
            },
          },
          {text: promptText},
        ],
      },
    });
    return (response.text ?? '').trim();
  } finally {
    if (uploaded.name) {
      await ai.files.delete({name: uploaded.name}).catch(() => undefined);
    }
  }
}

async function transcribeAudioFile(
  filePath: string,
  fileSize: number,
  mimeType: string
): Promise<string> {
  const aiBeta = getGeminiClient('v1beta');
  try {
    return await runTranscriptionWithModel(aiBeta, 'gemini-3.5-transcribe', filePath, fileSize, mimeType);
  } catch (err) {
    if (isModelNotFoundOrUnsupported(err)) {
      const aiDefault = getGeminiClient();
      return await runTranscriptionWithModel(aiDefault, 'gemini-4-hydrogen', filePath, fileSize, mimeType);
    }
    throw err;
  }
}

interface ExtractedActionItem {
  task?: string;
  pic?: string;
  deadline?: string;
}

interface ExtractedMinutesJson {
  meetingTitle?: string;
  meetingDate?: string;
  participants?: string;
  discussionSummary?: string;
  decisions?: string;
  actionItems?: ExtractedActionItem[];
}

async function extractMinutesWithGemini(
  ai: GoogleGenAI,
  transcript: string,
  metadata: {title: string; date: string; participants: string}
): Promise<ExtractedMinutesJson> {
  const metadataHints = [
    metadata.title ? `Judul dari pengguna: ${metadata.title}` : '',
    metadata.date ? `Tanggal dari pengguna: ${metadata.date}` : '',
    metadata.participants ? `Peserta dari pengguna: ${metadata.participants}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${metadataHints ? `${metadataHints}\n\n` : ''}Transkrip Rapat:\n${transcript}`,
    config: {
      systemInstruction:
        'Anda adalah asisten notulis rapat profesional berbahasa Indonesia. Ekstrak transkrip rapat menjadi JSON notulensi terstruktur yang akurat berdasarkan isi transkrip dan metadata pengguna. Format poin pembahasan dan keputusan memakai baris berawalan "- ". Jika PIC atau tenggat waktu pada action item tidak disebutkan di transkrip, isi dengan "-". Jika keputusan rapat tidak ada, isi string kosong "". Jangan mengarang informasi yang tidak ada di transkrip.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          meetingTitle: {
            type: Type.STRING,
            description: 'Judul atau topik utama rapat (maksimal 200 karakter).',
          },
          meetingDate: {
            type: Type.STRING,
            description: 'Tanggal pelaksanaan rapat dalam format Indonesia.',
          },
          participants: {
            type: Type.STRING,
            description: 'Daftar nama atau peran peserta rapat, dipisahkan koma.',
          },
          discussionSummary: {
            type: Type.STRING,
            description: 'Poin-poin ringkasan pembahasan rapat, tiap poin diawali "- ".',
          },
          decisions: {
            type: Type.STRING,
            description: 'Daftar kesepakatan final rapat, tiap poin diawali "- ", atau kosong jika tidak ada.',
          },
          actionItems: {
            type: Type.ARRAY,
            description: 'Daftar tindak lanjut rapat.',
            items: {
              type: Type.OBJECT,
              properties: {
                task: {type: Type.STRING, description: 'Tugas yang harus dikerjakan.'},
                pic: {type: Type.STRING, description: 'Penanggung jawab tugas atau "-" jika tidak disebut.'},
                deadline: {type: Type.STRING, description: 'Tenggat waktu atau "-" jika tidak disebut.'},
              },
            },
          },
        },
      },
    },
  });

  const jsonText = (response.text ?? '{}').trim();
  return JSON.parse(jsonText) as ExtractedMinutesJson;
}

function mapServerError(err: unknown): {status: number; message: string; code?: string} {
  if (err instanceof Error) {
    const rawMessage = err.message ?? '';
    const lower = rawMessage.toLowerCase();
    console.error('[NotulaAI server error]', rawMessage.slice(0, 500));

    if (rawMessage === 'MISSING_GEMINI_API_KEY') {
      return {
        status: 500,
        code: 'MISSING_GEMINI_API_KEY',
        message: 'Kunci Gemini API belum tersedia di server. Periksa pengaturan Secrets pada AI Studio.',
      };
    }
    if (rawMessage === 'INVALID_AUDIO_FORMAT') {
      return {
        status: 400,
        code: 'INVALID_AUDIO_FORMAT',
        message: 'Format file tidak didukung. Gunakan MP3, WAV, M4A, atau OGG.',
      };
    }
    if (lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('"code":403')) {
      return {
        status: 403,
        code: 'PERMISSION_DENIED',
        message: 'Akses Gemini API ditolak. Periksa validitas GEMINI_API_KEY di panel Secrets.',
      };
    }
    if (lower.includes('not_found') || lower.includes('"code":404')) {
      return {
        status: 502,
        code: 'MODEL_NOT_FOUND',
        message: 'Model transkripsi tidak tersedia sementara. Silakan coba beberapa saat lagi.',
      };
    }
    if (lower.includes('invalid_argument') || lower.includes('"code":400')) {
      return {
        status: 400,
        code: 'INVALID_ARGUMENT',
        message: 'File audio tidak dapat diproses oleh layanan transkripsi. Pastikan format audio valid (MP3, WAV, M4A, atau OGG).',
      };
    }
    if (lower.includes('resource_exhausted') || lower.includes('"code":429') || lower.includes('429')) {
      return {
        status: 429,
        code: 'RESOURCE_EXHAUSTED',
        message: 'Batas kuota pemrosesan AI sementara tercapai. Tunggu beberapa saat lalu coba lagi.',
      };
    }
    return {
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Terjadi gangguan saat mentranskripsikan audio atau menyusun notulensi. Silakan coba lagi.',
    };
  }
  return {
    status: 500,
    code: 'UNKNOWN_ERROR',
    message: 'Terjadi gangguan saat mentranskripsikan audio atau menyusun notulensi. Silakan coba lagi.',
  };
}

async function assembleChunkedAudio(
  uploadId: string,
  totalChunks: number,
  originalName: string
): Promise<{assembledPath: string; totalSize: number; partPaths: string[]}> {
  const ext = path.extname(originalName).toLowerCase();
  const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.audio';
  const assembledPath = path.join(os.tmpdir(), `notula-assembled-${crypto.randomUUID()}${safeExt}`);
  const partPaths: string[] = [];
  let totalSize = 0;

  const handle = await fs.open(assembledPath, 'w');
  try {
    for (let i = 0; i < totalChunks; i += 1) {
      const partPath = path.join(CHUNK_TEMP_DIR, `${uploadId}.part.${i}`);
      partPaths.push(partPath);
      const stat = await fs.stat(partPath);
      totalSize += stat.size;
      if (totalSize > MAX_AUDIO_SIZE_BYTES) {
        throw new Error('FILE_TOO_LARGE');
      }
      const data = await fs.readFile(partPath);
      await handle.write(data);
    }
  } finally {
    await handle.close();
  }

  return {assembledPath, totalSize, partPaths};
}

async function startServer() {
  const app = express();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'node',
      maxDirectBytes: 512 * 1024,
      supportsChunked: true,
    });
  });

  app.post('/api/upload-chunk', (req: Request, res: Response) => {
    chunkUpload.single('chunk')(req, res, async (uploadErr: unknown) => {
      const tempFile = req.file;
      try {
        if (uploadErr instanceof multer.MulterError) {
          res.status(400).json({error: 'Ukuran potongan audio melebihi batas yang diizinkan.'});
          return;
        }
        if (uploadErr) {
          const mapped = mapServerError(uploadErr);
          res.status(mapped.status).json({error: mapped.message});
          return;
        }
        if (!tempFile) {
          res.status(400).json({error: 'Potongan file audio tidak ditemukan.'});
          return;
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const uploadId = typeof body.uploadId === 'string' ? body.uploadId.trim() : '';
        const chunkIndex = Number(body.chunkIndex);
        const totalChunks = Number(body.totalChunks);
        const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
        const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';

        if (!UUID_REGEX.test(uploadId)) {
          res.status(400).json({error: 'Identitas unggahan tidak valid.'});
          return;
        }
        if (
          !Number.isInteger(chunkIndex) ||
          !Number.isInteger(totalChunks) ||
          totalChunks < 1 ||
          totalChunks > MAX_TOTAL_CHUNKS ||
          chunkIndex < 0 ||
          chunkIndex >= totalChunks
        ) {
          res.status(400).json({error: 'Indeks potongan file audio tidak valid.'});
          return;
        }
        if (!isAllowedAudioMeta(fileName, mimeType)) {
          res.status(400).json({error: 'Format file tidak didukung. Gunakan MP3, WAV, M4A, atau OGG.'});
          return;
        }

        const targetPartPath = path.join(CHUNK_TEMP_DIR, `${uploadId}.part.${chunkIndex}`);
        await fs.rename(tempFile.path, targetPartPath);

        res.json({ok: true, chunkIndex});
      } catch (err) {
        if (tempFile?.path) {
          await fs.unlink(tempFile.path).catch(() => undefined);
        }
        const mapped = mapServerError(err);
        res.status(mapped.status).json({error: mapped.message});
      }
    });
  });

  app.post('/api/transcribe-and-extract', (req: Request, res: Response) => {
    req.setTimeout(5 * 60 * 1000);
    res.setTimeout(5 * 60 * 1000);

    upload.single('audio')(req, res, async (uploadErr: unknown) => {
      if (uploadErr instanceof multer.MulterError) {
        if (uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({error: 'Ukuran file melebihi batas 100 MB.'});
          return;
        }
        res.status(400).json({error: 'Gagal membaca file audio yang diunggah.'});
        return;
      }
      if (uploadErr) {
        const mapped = mapServerError(uploadErr);
        res.status(mapped.status).json({error: mapped.message});
        return;
      }

      const uploadedFile = req.file;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const isTranscribeOnly = typeof body.mode === 'string' && body.mode.trim() === 'transcribe-only';
      const titleInput = typeof body.title === 'string' ? body.title.trim().slice(0, MAX_TITLE_LENGTH) : '';
      const dateInput = typeof body.date === 'string' ? body.date.trim().slice(0, 100) : '';
      const participantsInput = typeof body.participants === 'string' ? body.participants.trim().slice(0, 2000) : '';
      const transcriptOverride =
        typeof body.transcriptOverride === 'string' ? body.transcriptOverride.trim().slice(0, 200000) : '';
      const chunkUploadId = typeof body.chunkUploadId === 'string' ? body.chunkUploadId.trim() : '';
      const totalChunks = Number(body.totalChunks);
      const chunkFileName = typeof body.chunkFileName === 'string' ? body.chunkFileName.trim() : '';
      const chunkMimeType = typeof body.chunkMimeType === 'string' ? body.chunkMimeType.trim() : '';

      const filesToDelete: string[] = [];
      if (uploadedFile?.path) {
        filesToDelete.push(uploadedFile.path);
      }

      try {
        let activeAudioPath = uploadedFile?.path ?? '';
        let activeAudioSize = uploadedFile?.size ?? 0;
        let activeAudioName = uploadedFile?.originalname ?? '';
        let activeAudioMime = uploadedFile?.mimetype ?? '';

        if (!activeAudioPath && chunkUploadId && !transcriptOverride) {
          if (
            !UUID_REGEX.test(chunkUploadId) ||
            !Number.isInteger(totalChunks) ||
            totalChunks < 1 ||
            totalChunks > MAX_TOTAL_CHUNKS ||
            !isAllowedAudioMeta(chunkFileName, chunkMimeType)
          ) {
            res.status(400).json({error: 'Data unggahan audio bertahap tidak valid.'});
            return;
          }

          const assembled = await assembleChunkedAudio(chunkUploadId, totalChunks, chunkFileName);
          filesToDelete.push(assembled.assembledPath, ...assembled.partPaths);
          activeAudioPath = assembled.assembledPath;
          activeAudioSize = assembled.totalSize;
          activeAudioName = chunkFileName;
          activeAudioMime = chunkMimeType;
        }

        if (!activeAudioPath && !transcriptOverride) {
          res.status(400).json({
            error: 'Kirim file audio atau isi teks transkrip terlebih dahulu sebelum memproses notulensi.',
          });
          return;
        }

        if (activeAudioPath && activeAudioSize <= 0) {
          res.status(400).json({
            error: 'File audio kosong (0 byte). Pilih file rekaman lain yang berisi suara.',
          });
          return;
        }

        const ai = getGeminiClient();
        let finalTranscript = transcriptOverride;

        if (activeAudioPath && !finalTranscript) {
          const safeMime = resolveSafeAudioMimeType(activeAudioName, activeAudioMime);
          finalTranscript = await transcribeAudioFile(activeAudioPath, activeAudioSize, safeMime);
        }

        if (isTranscribeOnly) {
          res.json({rawTranscript: finalTranscript});
          return;
        }

        if (!finalTranscript) {
          res.status(422).json({
            error:
              'Tidak ada ucapan yang terdeteksi pada rekaman audio tersebut. Pastikan audio berisi suara yang jelas atau isi transkrip secara manual.',
          });
          return;
        }

        const extracted = await extractMinutesWithGemini(ai, finalTranscript, {
          title: titleInput,
          date: dateInput,
          participants: participantsInput,
        });

        const normalizedActions = Array.isArray(extracted.actionItems)
          ? extracted.actionItems
              .filter((item) => item && (item.task?.trim() || item.pic?.trim() || item.deadline?.trim()))
              .map((item, index) => ({
                id: `act-${Date.now()}-${index + 1}`,
                task: (item.task ?? '').trim() || '-',
                pic: (item.pic ?? '').trim() || '-',
                deadline: (item.deadline ?? '').trim() || '-',
              }))
          : [];

        res.json({
          rawTranscript: finalTranscript,
          meetingTitle: (titleInput || extracted.meetingTitle || '').trim().slice(0, MAX_TITLE_LENGTH),
          meetingDate: (dateInput || extracted.meetingDate || '').trim() || formatIndonesianDate(new Date()),
          participants: (participantsInput || extracted.participants || '').trim(),
          discussionSummary: (extracted.discussionSummary ?? '').trim() || `- ${finalTranscript}`,
          decisions: (extracted.decisions ?? '').trim(),
          actionItems: normalizedActions,
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'FILE_TOO_LARGE') {
          res.status(400).json({error: 'Ukuran file melebihi batas 100 MB.'});
          return;
        }
        const mapped = mapServerError(err);
        res.status(mapped.status).json({error: mapped.message});
      } finally {
        for (const targetPath of filesToDelete) {
          await fs.unlink(targetPath).catch(() => undefined);
        }
      }
    });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({error: 'Layanan API yang diminta tidak ditemukan.'});
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const mapped = mapServerError(err);
    res.status(mapped.status).json({error: mapped.message});
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NotulaAI server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
