// Komponen penampil transkrip mentah baca-saja sebagai referensi saat menyunting draf (FT-07).

import {useState} from 'react';
import {Check, ChevronDown, ChevronUp, Copy, FileText} from 'lucide-react';
import {countTranscriptWords} from '../lib/draft';

interface RawTranscriptViewerProps {
  rawTranscript: string;
}

export function RawTranscriptViewer({rawTranscript}: RawTranscriptViewerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const wordCount = countTranscriptWords(rawTranscript);
  const hasContent = wordCount > 0;

  async function handleCopy() {
    if (!hasContent) {
      return;
    }
    try {
      await navigator.clipboard.writeText(rawTranscript);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className="min-h-[44px] px-3 py-2 rounded-xl bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <FileText className="w-4 h-4 text-blue-700" aria-hidden="true" />
          <span>Lihat Transkrip Mentah</span>
          {isOpen ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-neutral-200 text-neutral-800 px-3 py-1 text-sm font-medium tabular-nums">
            {wordCount} kata
          </span>

          {hasContent && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-800">Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Salin Transkrip</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="rounded-xl bg-white border border-neutral-200 p-4 max-h-60 overflow-y-auto">
          {hasContent ? (
            <p className="text-sm text-neutral-800 whitespace-pre-line leading-relaxed select-text">
              {rawTranscript}
            </p>
          ) : (
            <p className="text-sm text-neutral-600">
              Belum ada transkrip mentah untuk rapat ini.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
