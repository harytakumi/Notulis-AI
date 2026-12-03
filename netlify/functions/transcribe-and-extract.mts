// Fungsi serverless Netlify untuk transkripsi audio dan ekstraksi notulensi menggunakan Gemini API.

import {Buffer} from 'node:buffer';
import {GoogleGenAI, Type} from '@google/genai';

const MAX_NETLIFY_AUDIO_BYTES = 4500000;
const MAX_TITLE_LENGTH = 200;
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function formatIndonesianDate(date: Date): string {
  return `${date.getDate()} ${INDONESIAN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
}

function resolveSafeAudioMimeType(originalName: string, reportedMime: string): string {
  const ext = getExtension(originalName);
  if (ext === '.mp3') return 'audio/mp3';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.webm') return 'audio/webm';
  if (reportedMime.startsWith('audio/')) return reportedMime.split(';')[0];
  return 'audio/mp3';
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

async function transcribeInlineAudio(base64Audio: string, mimeType: string): Promise<string> {
  const promptText =
    'Transkripsikan seluruh percakapan dalam rekaman audio rapat ini secara lengkap dan akurat dalam Bahasa Indonesia (pertahankan istilah bisnis atau teknis Bahasa Inggris apa adanya). Jika audio hanya berisi hening atau tidak ada ucapan manusia sama sekali, kembalikan string kosong tanpa keterangan tambahan. Kembalikan hanya teks transkrip rapat tanpa komentar pembuka atau penutup.';

  const parts = [
    {
      inlineData: {
        mimeType,
        data: base64Audio,
      },
    },
    {text: promptText},
  ];

  const aiBeta = getGeminiClient('v1beta');
  try {
    const res = await aiBeta.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {parts},
    });
    return (res.text ?? '').trim();
  } catch (err) {
    if (isModelNotFoundOrUnsupported(err)) {
      const aiDefault = getGeminiClient();
      const res = await aiDefault.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {parts},
      });
      return (res.text ?? '').trim();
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

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return jsonResponse({error: 'Metode permintaan tidak didukung.'}, 405);
  }

  try {
    const formData = await req.formData();
    const audioEntry = formData.get('audio');
    const modeRaw = formData.get('mode');
    const titleRaw = formData.get('title');
    const dateRaw = formData.get('date');
    const participantsRaw = formData.get('participants');
    const transcriptRaw = formData.get('transcriptOverride');

    const isTranscribeOnly = typeof modeRaw === 'string' && modeRaw.trim() === 'transcribe-only';
    const titleInput = typeof titleRaw === 'string' ? titleRaw.trim().slice(0, MAX_TITLE_LENGTH) : '';
    const dateInput = typeof dateRaw === 'string' ? dateRaw.trim().slice(0, 100) : '';
    const participantsInput = typeof participantsRaw === 'string' ? participantsRaw.trim().slice(0, 2000) : '';
    const transcriptOverride = typeof transcriptRaw === 'string' ? transcriptRaw.trim().slice(0, 200000) : '';

    let finalTranscript = transcriptOverride;

    if (!finalTranscript) {
      if (!(audioEntry instanceof File)) {
        return jsonResponse(
          {error: 'Kirim file audio atau isi teks transkrip terlebih dahulu sebelum memproses notulensi.'},
          400
        );
      }

      if (audioEntry.size <= 0) {
        return jsonResponse(
          {error: 'File audio kosong (0 byte). Pilih file rekaman lain yang berisi suara.'},
          400
        );
      }

      if (audioEntry.size > MAX_NETLIFY_AUDIO_BYTES) {
        return jsonResponse(
          {error: 'Ukuran file melebihi batas unggahan Netlify Functions (maksimal 4,5 MB).'},
          400
        );
      }

      const ext = getExtension(audioEntry.name);
      const isMimeAudio = audioEntry.type.startsWith('audio/') || audioEntry.type === 'application/ogg';
      if (!ALLOWED_EXTENSIONS.has(ext) && !isMimeAudio) {
        return jsonResponse({error: 'Format file tidak didukung. Gunakan MP3, WAV, M4A, atau OGG.'}, 400);
      }

      const buffer = Buffer.from(await audioEntry.arrayBuffer());
      const safeMime = resolveSafeAudioMimeType(audioEntry.name, audioEntry.type);
      finalTranscript = await transcribeInlineAudio(buffer.toString('base64'), safeMime);
    }

    if (isTranscribeOnly) {
      return jsonResponse({rawTranscript: finalTranscript});
    }

    if (!finalTranscript) {
      return jsonResponse(
        {
          error:
            'Tidak ada ucapan yang terdeteksi pada rekaman audio tersebut. Pastikan audio berisi suara yang jelas atau isi transkrip secara manual.',
        },
        422
      );
    }

    const ai = getGeminiClient();
    const metadataHints = [
      titleInput ? `Judul dari pengguna: ${titleInput}` : '',
      dateInput ? `Tanggal dari pengguna: ${dateInput}` : '',
      participantsInput ? `Peserta dari pengguna: ${participantsInput}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const extractedRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `${metadataHints ? `${metadataHints}\n\n` : ''}Transkrip Rapat:\n${finalTranscript}`,
      config: {
        systemInstruction:
          'Anda adalah asisten notulis rapat profesional berbahasa Indonesia. Ekstrak transkrip rapat menjadi JSON notulensi terstruktur yang akurat berdasarkan isi transkrip dan metadata pengguna. Format poin pembahasan dan keputusan memakai baris berawalan "- ". Jika PIC atau tenggat waktu pada action item tidak disebutkan di transkrip, isi dengan "-". Jika keputusan rapat tidak ada, isi string kosong "". Jangan mengarang informasi yang tidak ada di transkrip.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            meetingTitle: {type: Type.STRING},
            meetingDate: {type: Type.STRING},
            participants: {type: Type.STRING},
            discussionSummary: {type: Type.STRING},
            decisions: {type: Type.STRING},
            actionItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  task: {type: Type.STRING},
                  pic: {type: Type.STRING},
                  deadline: {type: Type.STRING},
                },
              },
            },
          },
        },
      },
    });

    const extracted = JSON.parse((extractedRes.text ?? '{}').trim()) as ExtractedMinutesJson;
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

    return jsonResponse({
      rawTranscript: finalTranscript,
      meetingTitle: (titleInput || extracted.meetingTitle || '').trim().slice(0, MAX_TITLE_LENGTH),
      meetingDate: (dateInput || extracted.meetingDate || '').trim() || formatIndonesianDate(new Date()),
      participants: (participantsInput || extracted.participants || '').trim(),
      discussionSummary: (extracted.discussionSummary ?? '').trim() || `- ${finalTranscript}`,
      decisions: (extracted.decisions ?? '').trim(),
      actionItems: normalizedActions,
    });
  } catch (err) {
    if (err instanceof Error) {
      const lower = err.message.toLowerCase();
      if (err.message === 'MISSING_GEMINI_API_KEY') {
        return jsonResponse(
          {
            error:
              'Kunci GEMINI_API_KEY belum ditambahkan di Environment Variables Netlify. Tambahkan di pengaturan situs Netlify lalu deploy ulang.',
          },
          500
        );
      }
      if (lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('"code":403')) {
        return jsonResponse({error: 'Akses Gemini API ditolak. Periksa validitas GEMINI_API_KEY di Netlify.'}, 403);
      }
      if (lower.includes('resource_exhausted') || lower.includes('"code":429')) {
        return jsonResponse(
          {error: 'Batas kuota pemrosesan AI sementara tercapai. Tunggu beberapa saat lalu coba lagi.'},
          429
        );
      }
    }
    return jsonResponse(
      {error: 'Terjadi gangguan saat mentranskripsikan audio atau menyusun notulensi. Silakan coba lagi.'},
      500
    );
  }
};
