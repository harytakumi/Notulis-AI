// Komponen editor draf interaktif dan pratinjau dokumen notulensi (FT-05).

import {useState} from 'react';
import {Eye, PencilLine, Plus, Trash2} from 'lucide-react';
import {DRAFT_RULES, TEMPLATE_RULES} from '../config';
import {
  addActionItem,
  buildPlaceholderValues,
  removeActionItem,
  updateActionItem,
} from '../lib/draft';
import type {MinutesDraft, TemplateType} from '../types/notula';
import {RawTranscriptViewer} from './RawTranscriptViewer';

interface DraftEditorPreviewProps {
  draft: MinutesDraft;
  templateType: TemplateType;
  customTemplateName: string | null;
  onChangeDraft: (updated: MinutesDraft) => void;
}

export function DraftEditorPreview({
  draft,
  templateType,
  customTemplateName,
  onChangeDraft,
}: DraftEditorPreviewProps) {
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');

  const normalized = buildPlaceholderValues(draft);

  function updateField<K extends keyof MinutesDraft>(field: K, value: MinutesDraft[K]) {
    onChangeDraft({
      ...draft,
      [field]: value,
    });
  }

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Pilih tampilan draf"
        className="grid grid-cols-2 gap-3 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'edit'}
          onClick={() => setMobileView('edit')}
          className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            mobileView === 'edit'
              ? 'border-blue-700 bg-blue-50 text-blue-700'
              : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <PencilLine className="w-4 h-4" aria-hidden="true" />
          Sunting Draf
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'preview'}
          onClick={() => setMobileView('preview')}
          className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            mobileView === 'preview'
              ? 'border-blue-700 bg-blue-50 text-blue-700'
              : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <Eye className="w-4 h-4" aria-hidden="true" />
          Pratinjau Dokumen
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Formulir sunting draf notulensi"
          className={`bg-white rounded-2xl p-6 space-y-5 lg:col-span-7 ${
            mobileView === 'edit' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-neutral-900">Sunting Draf Notulensi</h2>
            <p className="text-base text-neutral-600">
              Periksa dan koreksi isi setiap bagian sebelum membuat dokumen PDF.
            </p>
          </div>

          <RawTranscriptViewer rawTranscript={draft.rawTranscript} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="draft-meeting-title" className="block text-sm font-medium text-neutral-900">
                Judul Rapat
              </label>
              <input
                id="draft-meeting-title"
                name="draftTitle"
                type="text"
                maxLength={DRAFT_RULES.maxTitleLength}
                value={draft.meetingTitle}
                onChange={(e) => updateField('meetingTitle', e.target.value)}
                placeholder="Isi judul rapat"
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="draft-meeting-date" className="block text-sm font-medium text-neutral-900">
                Tanggal Rapat
              </label>
              <input
                id="draft-meeting-date"
                name="draftDate"
                type="text"
                value={draft.meetingDate}
                onChange={(e) => updateField('meetingDate', e.target.value)}
                placeholder="Contoh: 3 Desember 2026"
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="draft-participants" className="block text-sm font-medium text-neutral-900">
              Daftar Peserta
            </label>
            <textarea
              id="draft-participants"
              name="draftParticipants"
              rows={2}
              value={draft.participants}
              onChange={(e) => updateField('participants', e.target.value)}
              placeholder="Nama atau peran peserta rapat"
              className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="draft-summary" className="block text-sm font-medium text-neutral-900">
              Ringkasan Pembahasan
            </label>
            <textarea
              id="draft-summary"
              name="draftSummary"
              rows={5}
              value={draft.discussionSummary}
              onChange={(e) => updateField('discussionSummary', e.target.value)}
              placeholder="Poin-poin utama pembahasan rapat"
              className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 leading-relaxed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="draft-decisions" className="block text-sm font-medium text-neutral-900">
              Keputusan Rapat
            </label>
            <textarea
              id="draft-decisions"
              name="draftDecisions"
              rows={3}
              value={draft.decisions}
              onChange={(e) => updateField('decisions', e.target.value)}
              placeholder="Daftar kesepakatan final rapat"
              className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 leading-relaxed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-neutral-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-neutral-900">Daftar Tindak Lanjut</h3>
              <button
                type="button"
                onClick={() => updateField('actionItems', addActionItem(draft.actionItems))}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-blue-700 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Tambah Tindak Lanjut
              </button>
            </div>

            {draft.actionItems.length === 0 ? (
              <p className="text-sm text-neutral-600">
                Belum ada tindak lanjut. Kolom kosong akan diisi tanda &quot;{TEMPLATE_RULES.emptyPlaceholderFallback}&quot; pada dokumen.
              </p>
            ) : (
              <div className="space-y-4">
                {draft.actionItems.map((item, index) => (
                  <div
                    key={item.id}
                    className="pb-4 border-b border-neutral-200 last:border-b-0 last:pb-0 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-neutral-700 tabular-nums">
                        Tindak Lanjut {index + 1}
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus baris tindak lanjut ${index + 1}`}
                        onClick={() => updateField('actionItems', removeActionItem(draft.actionItems, item.id))}
                        className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-red-50 text-red-700 text-sm font-medium inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        Hapus
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`action-task-${item.id}`}
                        className="block text-sm font-medium text-neutral-900"
                      >
                        Tugas
                      </label>
                      <input
                        id={`action-task-${item.id}`}
                        name={`actionTask-${index}`}
                        type="text"
                        value={item.task}
                        onChange={(e) =>
                          updateField(
                            'actionItems',
                            updateActionItem(draft.actionItems, item.id, {task: e.target.value})
                          )
                        }
                        placeholder="Deskripsi tugas"
                        className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`action-pic-${item.id}`}
                          className="block text-sm font-medium text-neutral-900"
                        >
                          Penanggung Jawab (PIC)
                        </label>
                        <input
                          id={`action-pic-${item.id}`}
                          name={`actionPic-${index}`}
                          type="text"
                          value={item.pic}
                          onChange={(e) =>
                            updateField(
                              'actionItems',
                              updateActionItem(draft.actionItems, item.id, {pic: e.target.value})
                            )
                          }
                          placeholder="Nama PIC"
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor={`action-deadline-${item.id}`}
                          className="block text-sm font-medium text-neutral-900"
                        >
                          Tenggat Waktu
                        </label>
                        <input
                          id={`action-deadline-${item.id}`}
                          name={`actionDeadline-${index}`}
                          type="text"
                          value={item.deadline}
                          onChange={(e) =>
                            updateField(
                              'actionItems',
                              updateActionItem(draft.actionItems, item.id, {deadline: e.target.value})
                            )
                          }
                          placeholder="Kosongkan jika belum ditentukan"
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-base text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section
          aria-label="Pratinjau dokumen notulensi"
          className={`bg-white rounded-2xl p-6 space-y-4 lg:col-span-5 ${
            mobileView === 'preview' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200">
            <h2 className="text-lg font-semibold text-neutral-900">Pratinjau Notulensi</h2>
            <span className="rounded-full bg-neutral-100 text-neutral-700 px-3 py-1 text-sm font-medium">
              {templateType === 'CUSTOM_DOCX' && customTemplateName
                ? customTemplateName
                : 'Template Standar'}
            </span>
          </div>

          <div className="space-y-4 text-sm text-neutral-800">
            <div className="space-y-1">
              <p className="text-sm text-neutral-600">Judul Rapat</p>
              <p className="text-base font-semibold text-neutral-900">{normalized.judul_rapat}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-neutral-200">
              <div className="space-y-0.5">
                <p className="text-sm text-neutral-600">Tanggal</p>
                <p className="text-sm font-medium text-neutral-900">{normalized.tanggal_rapat}</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-sm text-neutral-600">Peserta</p>
                <p className="text-sm font-medium text-neutral-900 whitespace-pre-line">
                  {normalized.daftar_peserta}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-sm font-semibold text-neutral-900">Ringkasan Pembahasan</p>
              <p className="text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                {normalized.ringkasan_pembahasan}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-sm font-semibold text-neutral-900">Keputusan Rapat</p>
              <p className="text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                {normalized.keputusan_rapat}
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-neutral-200">
              <p className="text-sm font-semibold text-neutral-900">Daftar Tindak Lanjut</p>
              {normalized.actionItemsList.length === 0 ? (
                <p className="text-sm text-neutral-700">{TEMPLATE_RULES.emptyPlaceholderFallback}</p>
              ) : (
                <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-700">
                        <th className="px-3 py-2 font-medium">Tugas</th>
                        <th className="px-3 py-2 font-medium">PIC</th>
                        <th className="px-3 py-2 font-medium">Tenggat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {normalized.actionItemsList.map((row, idx) => (
                        <tr key={idx} className="border-b border-neutral-200 last:border-b-0">
                          <td className="px-3 py-2 text-neutral-900">{row.task}</td>
                          <td className="px-3 py-2 text-neutral-800">{row.pic}</td>
                          <td className="px-3 py-2 text-neutral-800">{row.deadline}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
