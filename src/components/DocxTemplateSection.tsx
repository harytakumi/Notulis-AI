// Komponen pemilihan dan validasi template .docx (FT-03) beserta panduan placeholder dan unduh contoh template.

import {useRef, useState, type ChangeEvent} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Upload,
} from 'lucide-react';
import {PLACEHOLDER_GUIDE, TEMPLATE_RULES} from '../config';
import {
  createDefaultDocxUint8Array,
  scanDocxPlaceholders,
  validateDocxFileMeta,
  type NoTagFallbackMode,
} from '../lib/docx';
import {formatFileSize} from '../lib/format';
import type {TemplateType} from '../types/notula';

export interface CustomTemplatePayload {
  fileName: string;
  fileSize: number;
  arrayBuffer: ArrayBuffer;
  detectedTags: string[];
  recognizedTags: string[];
  customTags: string[];
  fallbackMode: NoTagFallbackMode;
}

interface DocxTemplateSectionProps {
  templateType: TemplateType;
  customTemplate: CustomTemplatePayload | null;
  onSelectTemplateType: (type: TemplateType) => void;
  onCustomTemplateValidated: (payload: CustomTemplatePayload) => void;
  onUpdateFallbackMode: (mode: NoTagFallbackMode) => void;
  onClearCustomTemplate: () => void;
}

export function DocxTemplateSection({
  templateType,
  customTemplate,
  onSelectTemplateType,
  onCustomTemplateValidated,
  onUpdateFallbackMode,
  onClearCustomTemplate,
}: DocxTemplateSectionProps) {
  const [showGuide, setShowGuide] = useState(false);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTriggerRef = useRef<HTMLButtonElement | null>(null);

  function focusErrorButton() {
    window.requestAnimationFrame(() => {
      uploadTriggerRef.current?.focus();
    });
  }

  async function handleCopyTag(tag: string) {
    try {
      await navigator.clipboard.writeText(tag);
      setCopiedTag(tag);
      window.setTimeout(() => {
        setCopiedTag((prev) => (prev === tag ? null : prev));
      }, 1500);
    } catch {
      setCopiedTag(null);
    }
  }

  function handleDownloadSampleTemplate() {
    const bytes = createDefaultDocxUint8Array();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'contoh_template_notula.docx';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setErrorMessage(null);
    const metaValidation = validateDocxFileMeta(file);
    if (!metaValidation.valid) {
      setErrorMessage(metaValidation.errorMessage);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      focusErrorButton();
      return;
    }

    setIsReading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const scanResult = scanDocxPlaceholders(arrayBuffer);

      if (!scanResult.valid) {
        setErrorMessage(scanResult.errorMessage);
        focusErrorButton();
        return;
      }

      onCustomTemplateValidated({
        fileName: file.name,
        fileSize: file.size,
        arrayBuffer,
        detectedTags: scanResult.detectedTags,
        recognizedTags: scanResult.recognizedTags,
        customTags: scanResult.customTags,
        fallbackMode: 'APPEND_TO_END',
      });
    } catch {
      setErrorMessage(TEMPLATE_RULES.messages.corruptDocx);
      focusErrorButton();
    } finally {
      setIsReading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleFallbackSelection(mode: NoTagFallbackMode) {
    if (mode === 'USE_DEFAULT') {
      onClearCustomTemplate();
      onSelectTemplateType('DEFAULT');
      return;
    }
    onUpdateFallbackMode(mode);
  }

  return (
    <section className="bg-white rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-neutral-900">Template Dokumen Rapat</h2>
          <p className="text-base text-neutral-600">
            Pilih template standar atau unggah template .docx milik kantor Anda.
          </p>
        </div>

        <button
          type="button"
          aria-expanded={showGuide}
          onClick={() => setShowGuide((prev) => !prev)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <span>Lihat Panduan Tag</span>
          {showGuide ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {showGuide && (
        <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-neutral-700">
              Salin tag di bawah ini ke dalam file Microsoft Word (.docx) Anda.
            </p>
            <button
              type="button"
              onClick={handleDownloadSampleTemplate}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-blue-700 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Unduh Contoh Template
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PLACEHOLDER_GUIDE.map((item) => {
              const isCopied = copiedTag === item.tag;
              return (
                <div
                  key={item.tag}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white border border-neutral-200 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-900 truncate">{item.tag}</p>
                    <p className="text-sm text-neutral-600 truncate">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyTag(item.tag)}
                    aria-label={`Salin ${item.tag}`}
                    className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-sm font-medium inline-flex items-center gap-1.5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                        <span className="text-emerald-800">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div role="radiogroup" aria-label="Jenis template notulensi" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          role="radio"
          aria-checked={templateType === 'DEFAULT'}
          onClick={() => {
            setErrorMessage(null);
            onSelectTemplateType('DEFAULT');
          }}
          className={`min-h-[44px] p-4 rounded-xl border text-left space-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            templateType === 'DEFAULT'
              ? 'border-blue-700 bg-blue-50'
              : 'border-neutral-200 bg-white hover:bg-neutral-50'
          }`}
        >
          <p className={`text-base font-medium ${templateType === 'DEFAULT' ? 'text-blue-700' : 'text-neutral-900'}`}>
            Template Standar Bawaan
          </p>
          <p className="text-sm text-neutral-600">
            Susunan resmi siap pakai tanpa perlu mengunggah file.
          </p>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={templateType === 'CUSTOM_DOCX'}
          onClick={() => {
            setErrorMessage(null);
            onSelectTemplateType('CUSTOM_DOCX');
          }}
          className={`min-h-[44px] p-4 rounded-xl border text-left space-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            templateType === 'CUSTOM_DOCX'
              ? 'border-blue-700 bg-blue-50'
              : 'border-neutral-200 bg-white hover:bg-neutral-50'
          }`}
        >
          <p className={`text-base font-medium ${templateType === 'CUSTOM_DOCX' ? 'text-blue-700' : 'text-neutral-900'}`}>
            Unggah Template .docx Sendiri
          </p>
          <p className="text-sm text-neutral-600">
            Pertahankan kop surat dan tabel dokumen organisasi Anda.
          </p>
        </button>
      </div>

      {templateType === 'CUSTOM_DOCX' && (
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            id="docx-template-input"
            name="docxTemplateFile"
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFileChange}
            className="sr-only"
          />

          {!customTemplate ? (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <label htmlFor="docx-template-input" className="block text-base font-medium text-neutral-900">
                  Pilih File Template .docx
                </label>
                <p className="text-sm text-neutral-600">Format .docx maksimal 10 MB.</p>
              </div>
              <button
                ref={uploadTriggerRef}
                type="button"
                disabled={isReading}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                {isReading ? 'Memindai…' : 'Pilih Template'}
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-base font-medium text-neutral-900 break-all">
                      {customTemplate.fileName}
                    </p>
                    <p className="text-sm text-neutral-600 tabular-nums">
                      {formatFileSize(customTemplate.fileSize)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {customTemplate.detectedTags.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-800 px-3 py-1 text-sm font-medium">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      {customTemplate.detectedTags.length} Tag Terdeteksi
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 text-amber-800 px-3 py-1 text-sm font-medium">
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                      Tanpa Tag
                    </span>
                  )}

                  <button
                    ref={uploadTriggerRef}
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    Ganti Template
                  </button>
                </div>
              </div>

              {customTemplate.detectedTags.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-neutral-900">Tag yang ditemukan:</p>
                  <div className="flex flex-wrap gap-2">
                    {customTemplate.detectedTags.map((tag) => {
                      const isStandard = customTemplate.recognizedTags.includes(tag);
                      return (
                        <span
                          key={tag}
                          className={`rounded-full px-3 py-1 text-sm font-medium ${
                            isStandard
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-neutral-200 text-neutral-800'
                          }`}
                        >
                          {tag}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div role="status" className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-3 text-amber-800">
                  <div className="flex items-start gap-3 text-sm">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="font-medium">{TEMPLATE_RULES.messages.noTagsFound}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleFallbackSelection('APPEND_TO_END')}
                      className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        customTemplate.fallbackMode === 'APPEND_TO_END'
                          ? 'border-blue-700 bg-blue-50 text-blue-700'
                          : 'border-amber-300 bg-white text-neutral-900'
                      }`}
                    >
                      Sisipkan di Akhir Dokumen
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFallbackSelection('USE_DEFAULT')}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-300 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    >
                      Pakai Template Standar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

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
      )}
    </section>
  );
}
