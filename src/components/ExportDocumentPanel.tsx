// Komponen ekspor dokumen PDF dan DOCX terisi pada Langkah 3 (FT-06).

import {AlertCircle, CheckCircle2, Download, FileText} from 'lucide-react';
import {TEMPLATE_RULES} from '../config';
import {buildExportFilename} from '../lib/exportDoc';
import type {MinutesDraft, TemplateType} from '../types/notula';

interface ExportDocumentPanelProps {
  draft: MinutesDraft;
  templateType: TemplateType;
  customTemplateName: string | null;
  isExportingPdf: boolean;
  isExportingDocx: boolean;
  lastExportedFile: string | null;
  exportError: string | null;
  onExportPdf: () => void;
  onExportDocx: () => void;
}

export function ExportDocumentPanel({
  draft,
  templateType,
  customTemplateName,
  isExportingPdf,
  isExportingDocx,
  lastExportedFile,
  exportError,
  onExportPdf,
  onExportDocx,
}: ExportDocumentPanelProps) {
  const predictedPdfName = buildExportFilename(draft.meetingTitle, 'pdf');

  return (
    <section className="bg-white rounded-2xl p-6 space-y-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-neutral-900">Ekspor Dokumen Notulensi</h2>
        <p className="text-base text-neutral-600">
          Unduh hasil notulensi dalam format PDF atau Word (.docx) yang sudah terisi penuh.
        </p>
      </div>

      <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-2 text-sm">
        <div className="flex items-center gap-2 text-neutral-900 font-medium">
          <FileText className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          <span className="break-all">{predictedPdfName}</span>
        </div>
        <p className="text-neutral-600">
          Template:{' '}
          <strong className="text-neutral-900">
            {templateType === 'CUSTOM_DOCX' && customTemplateName
              ? customTemplateName
              : TEMPLATE_RULES.defaultTemplateName}
          </strong>
        </p>
        <p className="text-neutral-600">
          Seluruh placeholder kosong terisi tanda &quot;{TEMPLATE_RULES.emptyPlaceholderFallback}&quot; tanpa tag mentah tersisa.
        </p>
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-red-800 text-sm"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-medium">{exportError}</p>
        </div>
      )}

      {lastExportedFile && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-emerald-800 text-sm"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-medium">
            Dokumen {lastExportedFile} berhasil dibuat dan diunduh.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={isExportingPdf}
          onClick={onExportPdf}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          {isExportingPdf ? 'Membuat PDF…' : 'Export ke PDF'}
        </button>

        <button
          type="button"
          disabled={isExportingDocx}
          onClick={onExportDocx}
          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 disabled:opacity-60 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          {isExportingDocx ? 'Menyusun DOCX…' : 'Unduh DOCX Terisi'}
        </button>
      </div>
    </section>
  );
}
