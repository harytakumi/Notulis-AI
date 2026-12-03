// Menyediakan fungsi pengelolaan baris tindak lanjut dan normalisasi nilai placeholder notulensi sebelum ekspor.

import {DRAFT_RULES, TEMPLATE_RULES} from '../config';
import type {ActionItem, MinutesDraft} from '../types/notula';

export interface NormalizedActionItem {
  task: string;
  pic: string;
  deadline: string;
}

export interface NormalizedDraftMap {
  judul_rapat: string;
  tanggal_rapat: string;
  daftar_peserta: string;
  ringkasan_pembahasan: string;
  keputusan_rapat: string;
  action_items: string;
  actionItemsList: NormalizedActionItem[];
}

/**
 * Membuat baris tindak lanjut baru dengan kolom kosong siap sunting.
 */
export function createEmptyActionItem(): ActionItem {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    task: '',
    pic: '',
    deadline: '',
  };
}

/**
 * Menambahkan baris tindak lanjut baru ke daftar.
 */
export function addActionItem(items: ActionItem[]): ActionItem[] {
  return [...items, createEmptyActionItem()];
}

/**
 * Memperbarui salah satu kolom pada baris tindak lanjut tertentu.
 */
export function updateActionItem(
  items: ActionItem[],
  id: string,
  patch: Partial<Omit<ActionItem, 'id'>>
): ActionItem[] {
  return items.map((item) => (item.id === id ? {...item, ...patch} : item));
}

/**
 * Menghapus baris tindak lanjut berdasarkan ID.
 */
export function removeActionItem(items: ActionItem[], id: string): ActionItem[] {
  return items.filter((item) => item.id !== id);
}

/**
 * Menormalkan daftar tindak lanjut serta memformatnya menjadi daftar berpoin "Tugas - PIC - Tenggat".
 */
export function normalizeActionItems(items: ActionItem[]): NormalizedActionItem[] {
  const fallback: string = TEMPLATE_RULES.emptyPlaceholderFallback;
  return items
    .filter((item) => item.task.trim() || item.pic.trim() || item.deadline.trim())
    .map((item) => ({
      task: item.task.trim() || fallback,
      pic: item.pic.trim() || fallback,
      deadline: item.deadline.trim() || fallback,
    }));
}

/**
 * Memformat daftar tindak lanjut menjadi teks berpoin atau tanda "-" jika kosong.
 */
export function formatActionItemsText(items: ActionItem[]): string {
  const normalized = normalizeActionItems(items);
  if (normalized.length === 0) {
    return TEMPLATE_RULES.emptyPlaceholderFallback;
  }
  return normalized.map((item) => `- ${item.task} - ${item.pic} - ${item.deadline}`).join('\n');
}

/**
 * Mengubah draf suntingan menjadi peta nilai placeholder aman tanpa nilai kosong mentah.
 */
export function buildPlaceholderValues(draft: MinutesDraft): NormalizedDraftMap {
  const fallback: string = TEMPLATE_RULES.emptyPlaceholderFallback;
  const actionItemsList = normalizeActionItems(draft.actionItems);

  const safeTitle = draft.meetingTitle.trim().slice(0, DRAFT_RULES.maxTitleLength) || fallback;
  const safeDate = draft.meetingDate.trim() || fallback;
  const safeParticipants = draft.participants.trim() || fallback;
  const safeSummary = draft.discussionSummary.trim() || fallback;
  const safeDecisions = draft.decisions.trim() || fallback;

  return {
    judul_rapat: safeTitle,
    tanggal_rapat: safeDate,
    daftar_peserta: safeParticipants,
    ringkasan_pembahasan: safeSummary,
    keputusan_rapat: safeDecisions,
    action_items: formatActionItemsText(draft.actionItems),
    actionItemsList,
  };
}

/**
 * Menghitung jumlah kata pada teks transkrip mentah.
 */
export function countTranscriptWords(transcript: string): number {
  const trimmed = transcript.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}
