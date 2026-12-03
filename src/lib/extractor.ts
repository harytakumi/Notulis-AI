// Menyediakan mesin ekstraksi lokal di browser untuk memetakan transkrip dan metadata menjadi struktur MinutesDraft.

import {DRAFT_RULES, TEMPLATE_RULES, TRANSCRIPT_FILE_RULES} from '../config';
import type {ActionItem, MinutesDraft} from '../types/notula';
import {formatIndonesianDate} from './format';

export interface ExtractionInput {
  sessionId: string;
  transcript: string;
  title?: string;
  date?: string;
  participants?: string;
}

export interface TranscriptValidationResult {
  valid: boolean;
  errorMessage: string | null;
}

/**
 * Memastikan teks transkrip tidak kosong sebelum diproses ke draf notulensi.
 */
export function validateTranscriptInput(transcript: string): TranscriptValidationResult {
  if (!transcript.trim()) {
    return {
      valid: false,
      errorMessage:
        'Transkrip rapat masih kosong. Tangkap suara lewat mikrofon, isi teks secara manual, atau klik Gunakan Contoh Transkrip.',
    };
  }
  return {
    valid: true,
    errorMessage: null,
  };
}

/**
 * Memvalidasi ekstensi (.txt, .srt, .vtt) dan ukuran file impor transkrip maksimal 5 MB.
 */
export function validateTranscriptFileMeta(file: {
  name: string;
  size: number;
}): TranscriptValidationResult {
  const trimmedName = file.name.trim();
  const dotIndex = trimmedName.lastIndexOf('.');
  const extension = dotIndex >= 0 ? trimmedName.slice(dotIndex).toLowerCase() : '';

  const isAllowed = (TRANSCRIPT_FILE_RULES.allowedExtensions as readonly string[]).includes(extension);
  if (!isAllowed) {
    return {
      valid: false,
      errorMessage: TRANSCRIPT_FILE_RULES.messages.invalidFormat,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      errorMessage: TRANSCRIPT_FILE_RULES.messages.emptyFile,
    };
  }

  if (file.size > TRANSCRIPT_FILE_RULES.maxFileSizeBytes) {
    return {
      valid: false,
      errorMessage: TRANSCRIPT_FILE_RULES.messages.exceedsSize,
    };
  }

  return {
    valid: true,
    errorMessage: null,
  };
}

/**
 * Membersihkan isi file .txt, .srt, atau .vtt dari timestamp dan nomor segmen menjadi teks rapat rapi.
 */
export function parseTranscriptFileContent(rawContent: string, fileName: string): string {
  const cleanNewlines = rawContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const dotIndex = fileName.lastIndexOf('.');
  const extension = dotIndex >= 0 ? fileName.slice(dotIndex).toLowerCase() : '.txt';

  if (extension === '.txt') {
    return cleanNewlines.trim();
  }

  const lines = cleanNewlines.split('\n');
  const extractedLines: string[] = [];
  let skipVttHeaderBlock = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      skipVttHeaderBlock = false;
      continue;
    }

    if (extension === '.vtt') {
      if (/^WEBVTT\b/i.test(line)) {
        continue;
      }
      if (/^(NOTE|STYLE|REGION)\b/i.test(line)) {
        skipVttHeaderBlock = true;
        continue;
      }
      if (skipVttHeaderBlock) {
        continue;
      }
    }

    if (/^\d+$/.test(line)) {
      continue;
    }

    if (/\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s*-->\s*\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}/.test(line)) {
      continue;
    }

    const withoutTags = line.replace(/<\/?[^>]+>/g, '').trim();
    if (withoutTags) {
      extractedLines.push(withoutTags);
    }
  }

  return extractedLines.join('\n').trim();
}

export const SAMPLE_MEETING_TRANSCRIPT = `Judul: Rapat Koordinasi Persiapan Peluncuran Layanan
Tanggal: 3 Desember 2026
Peserta: Rina (Ketua Tim), Dimas (Operasional), Tari (Keuangan), Hendra (Teknis)

Rina membuka rapat dengan meninjau progres kesiapan materi panduan pengguna yang saat ini sudah mencapai 90 persen.
Dimas melaporkan bahwa jadwal pelatihan petugas layanan cabang sudah tersusun untuk minggu depan.
Tari menyampaikan anggaran publikasi masih tersisa sesuai batas kuartal keempat dan siap dicairkan bila persetujuan akhir sudah terbit.
Disepakati bahwa peluncuran tahap pertama dilaksanakan pada minggu kedua bulan ini dengan fokus wilayah Jabodetabek.
Diputuskan bahwa seluruh dokumen panduan operasional wajib menggunakan format terbaru sebelum dibagikan ke cabang.
Tindak lanjut: Finalisasi dokumen panduan cabang, PIC: Dimas, Tenggat: 8 Desember 2026.
Tindak lanjut: Pengujian sistem antrean cabang dan pengecekan kestabilan jaringan, PIC: Hendra.`;

const DECISION_REGEX =
  /\b(diputuskan|disepakati|keputusan|disetujui|kesepakatan|ditetapkan|sepakat)\b/i;

const ACTION_REGEX =
  /\b(tindak lanjut|action item|pic\b|tenggat|deadline|paling lambat|ditugaskan|harap menyiapkan|akan menyiapkan|akan menyelesaikan|bertanggung jawab)\b/i;

function createId(prefix: string, index: number): string {
  return `${prefix}-${Date.now()}-${index}`;
}

function splitIntoClauses(transcript: string): string[] {
  const lines = transcript
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  for (const line of lines) {
    if (/^(judul|topik|agenda|tanggal|peserta|hadir|daftar peserta|tindak lanjut|action item)\s*:/i.test(line)) {
      clauses.push(line);
      continue;
    }
    const parts = line
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter(Boolean);
    clauses.push(...parts);
  }
  return clauses;
}

function detectIndonesianDateInText(text: string): string | null {
  const monthNames =
    'Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember';
  const idDateRegex = new RegExp(`\\b(\\d{1,2}\\s+(?:${monthNames})\\s+\\d{4})\\b`, 'i');
  const idMatch = text.match(idDateRegex);
  if (idMatch) {
    return idMatch[1];
  }

  const slashMatch = text.match(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/);
  if (slashMatch) {
    return slashMatch[1];
  }
  return null;
}

function parseActionClause(clause: string, index: number): ActionItem {
  const fallback: string = TEMPLATE_RULES.emptyPlaceholderFallback;
  let working = clause.replace(/^(?:tindak lanjut|action item)\s*:\s*/i, '').trim();

  let pic: string = fallback;
  let deadline: string = fallback;

  const picMatch = working.match(
    /(?:,|\s|^)(?:PIC|Penanggung\s*Jawab)\s*:\s*([^,.;\n]+?)(?=(?:,|\.|;|$|\s+(?:tenggat|deadline|paling lambat|sebelum)\b))/i
  );
  if (picMatch) {
    pic = picMatch[1].trim() || fallback;
    working = working.replace(picMatch[0], ' ');
  } else {
    const olehMatch = working.match(/\boleh\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);
    if (olehMatch) {
      pic = olehMatch[1].trim() || fallback;
    }
  }

  const deadlineMatch = working.match(
    /(?:,|\s|^)(?:tenggat|deadline|paling lambat|sebelum)\s*(?:waktu)?\s*:?\s*([^.;\n]+?)(?=(?:\.|;|$))/i
  );
  if (deadlineMatch) {
    deadline = deadlineMatch[1].trim() || fallback;
    working = working.replace(deadlineMatch[0], ' ');
  }

  const cleanedTask = working
    .replace(/\s+/g, ' ')
    .replace(/[,;:\s]+$/g, '')
    .trim();

  return {
    id: createId('act', index),
    task: cleanedTask || clause.replace(/\.$/, '').trim(),
    pic,
    deadline,
  };
}

/**
 * Mengekstrak teks transkrip dan metadata opsional menjadi struktur MinutesDraft di browser.
 */
export function extractMinutesFromTranscript(input: ExtractionInput): MinutesDraft {
  const trimmedTitleInput = (input.title ?? '').trim().slice(0, DRAFT_RULES.maxTitleLength);
  const trimmedDateInput = (input.date ?? '').trim();
  const trimmedParticipantsInput = (input.participants ?? '').trim();
  const trimmedTranscript = input.transcript.trim();

  const clauses = splitIntoClauses(trimmedTranscript);

  let detectedTitle = '';
  let detectedDate = '';
  let detectedParticipants = '';
  const summaryLines: string[] = [];
  const decisionLines: string[] = [];
  const actionItems: ActionItem[] = [];

  for (const clause of clauses) {
    const titleMatch = clause.match(/^(?:judul|topik|agenda|rapat)\s*:\s*(.+)$/i);
    if (titleMatch) {
      if (!detectedTitle) {
        detectedTitle = titleMatch[1].trim().slice(0, DRAFT_RULES.maxTitleLength);
      }
      continue;
    }

    const dateMatch = clause.match(/^(?:tanggal|waktu)\s*:\s*(.+)$/i);
    if (dateMatch) {
      if (!detectedDate) {
        detectedDate = dateMatch[1].trim();
      }
      continue;
    }

    const participantsMatch = clause.match(/^(?:peserta|hadir|daftar peserta)\s*:\s*(.+)$/i);
    if (participantsMatch) {
      if (!detectedParticipants) {
        detectedParticipants = participantsMatch[1].trim();
      }
      continue;
    }

    if (ACTION_REGEX.test(clause)) {
      actionItems.push(parseActionClause(clause, actionItems.length + 1));
      continue;
    }

    if (DECISION_REGEX.test(clause)) {
      decisionLines.push(`- ${clause.replace(/^[-•]\s*/, '').trim()}`);
      continue;
    }

    summaryLines.push(`- ${clause.replace(/^[-•]\s*/, '').trim()}`);
  }

  const finalTitle = (trimmedTitleInput || detectedTitle).slice(0, DRAFT_RULES.maxTitleLength);
  const finalDate =
    trimmedDateInput ||
    detectedDate ||
    detectIndonesianDateInText(trimmedTranscript) ||
    formatIndonesianDate(new Date());
  const finalParticipants = trimmedParticipantsInput || detectedParticipants;

  return {
    draftId: createId('draft', 1),
    sessionId: input.sessionId,
    rawTranscript: trimmedTranscript,
    meetingTitle: finalTitle,
    meetingDate: finalDate,
    participants: finalParticipants,
    discussionSummary: summaryLines.join('\n'),
    decisions: decisionLines.join('\n'),
    actionItems,
  };
}
