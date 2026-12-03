// Menyediakan fungsi penamaan file ekspor, injeksi placeholder ke DOCX, dan pembuatan dokumen PDF di browser.

import Docxtemplater from 'docxtemplater';
import {jsPDF} from 'jspdf';
import PizZip from 'pizzip';
import {DRAFT_RULES, TEMPLATE_RULES} from '../config';
import type {MinutesDraft} from '../types/notula';
import {createDefaultDocxUint8Array, extractParagraphTextsFromXml, type NoTagFallbackMode} from './docx';
import {buildPlaceholderValues} from './draft';
import {formatDateYYYYMMDD} from './format';

/**
 * Menghasilkan nama file ekspor standar: Notulensi_[Judul_Rapat]_[YYYYMMDD].[ext].
 */
export function buildExportFilename(
  meetingTitle: string,
  extension: 'pdf' | 'docx',
  date: Date = new Date()
): string {
  const trimmed = meetingTitle.trim();
  const rawBase =
    !trimmed || trimmed === TEMPLATE_RULES.emptyPlaceholderFallback
      ? DRAFT_RULES.defaultTitleSlug
      : trimmed;

  const cleanSlug =
    rawBase
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || DRAFT_RULES.defaultTitleSlug;

  return `${DRAFT_RULES.exportFilePrefix}_${cleanSlug}_${formatDateYYYYMMDD(date)}.${extension}`;
}

/**
 * Mengambil baris teks kop surat dari header atau bagian atas template .docx custom (sebelum tag pertama).
 */
export function extractCustomHeaderLines(buffer: ArrayBuffer): string[] {
  try {
    const zip = new PizZip(buffer);
    const lines: string[] = [];

    const headerPaths = Object.keys(zip.files).filter((path) => /^word\/header\d*\.xml$/i.test(path));
    for (const path of headerPaths) {
      const entry = zip.file(path);
      if (!entry) {
        continue;
      }
      const paragraphs = extractParagraphTextsFromXml(entry.asText());
      for (const p of paragraphs) {
        const clean = p.replace(/\{\{[^}]+\}\}/g, '').trim();
        if (clean) {
          lines.push(clean);
        }
      }
    }

    if (lines.length === 0) {
      const docEntry = zip.file('word/document.xml');
      if (docEntry) {
        const paragraphs = extractParagraphTextsFromXml(docEntry.asText());
        for (const p of paragraphs) {
          if (p.includes('{{')) {
            break;
          }
          const clean = p.trim();
          if (clean && lines.length < 4) {
            lines.push(clean);
          }
        }
      }
    }

    return lines.slice(0, 4);
  } catch {
    return [];
  }
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function appendMinutesParagraphsToDocumentXml(documentXml: string, draft: MinutesDraft): string {
  const values = buildPlaceholderValues(draft);
  const blocks = [
    {label: 'NOTULENSI RAPAT', value: ''},
    {label: 'Judul Rapat', value: values.judul_rapat},
    {label: 'Tanggal Rapat', value: values.tanggal_rapat},
    {label: 'Daftar Peserta', value: values.daftar_peserta},
    {label: 'Ringkasan Pembahasan', value: values.ringkasan_pembahasan},
    {label: 'Keputusan Rapat', value: values.keputusan_rapat},
    {label: 'Daftar Tindak Lanjut', value: values.action_items},
  ];

  const paragraphsXml = blocks
    .map((block) => {
      if (!block.value) {
        return `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>${escapeXml(block.label)}</w:t></w:r></w:p>`;
      }
      const valueLines = block.value
        .split('\n')
        .map((line, idx) => `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
        .join('');
      return `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(block.label)}: </w:t></w:r><w:r>${valueLines}</w:r></w:p>`;
    })
    .join('');

  if (documentXml.includes('<w:sectPr')) {
    return documentXml.replace(/<w:sectPr/, `${paragraphsXml}<w:sectPr`);
  }
  return documentXml.replace('</w:body>', `${paragraphsXml}</w:body>`);
}

/**
 * Menyuntikkan hasil suntingan draf ke salinan template .docx di browser tanpa menyisakan tag {{...}}.
 */
export function injectDraftIntoDocx(
  sourceBuffer: ArrayBuffer | null,
  draft: MinutesDraft,
  options?: {
    fallbackMode?: NoTagFallbackMode;
    detectedTagsCount?: number;
  }
): Uint8Array {
  const baseInput = sourceBuffer ?? createDefaultDocxUint8Array();
  const zip = new PizZip(baseInput);

  if (
    sourceBuffer !== null &&
    options?.detectedTagsCount === 0 &&
    options?.fallbackMode === 'APPEND_TO_END'
  ) {
    const docEntry = zip.file('word/document.xml');
    if (docEntry) {
      const updatedXml = appendMinutesParagraphsToDocumentXml(docEntry.asText(), draft);
      zip.file('word/document.xml', updatedXml);
      return zip.generate({type: 'uint8array'});
    }
  }

  const values = buildPlaceholderValues(draft);
  const doc = new Docxtemplater(zip, {
    delimiters: {start: '{{', end: '}}'},
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => TEMPLATE_RULES.emptyPlaceholderFallback,
  });

  doc.render({
    judul_rapat: values.judul_rapat,
    tanggal_rapat: values.tanggal_rapat,
    daftar_peserta: values.daftar_peserta,
    ringkasan_pembahasan: values.ringkasan_pembahasan,
    keputusan_rapat: values.keputusan_rapat,
    action_items: values.action_items,
  });

  return doc.getZip().generate({type: 'uint8array'});
}

function stripAnyBraces(text: string): string {
  return text.replace(/\{\{[^}]*\}\}/g, TEMPLATE_RULES.emptyPlaceholderFallback);
}

/**
 * Menghasilkan file PDF A4 siap unduh langsung di browser menggunakan jsPDF.
 */
export function generateMinutesPdfBytes(
  draft: MinutesDraft,
  customHeaderLines: string[] = []
): Uint8Array {
  const values = buildPlaceholderValues(draft);
  const doc = new jsPDF({unit: 'mm', format: 'a4', orientation: 'portrait'});

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const maxWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 20;
  let y = 20;

  function ensureSpace(neededMm: number) {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 20;
    }
  }

  function writeWrappedParagraph(text: string, fontSize = 10.5, isBold = false, lineHeight = 5.5) {
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    const safeText = stripAnyBraces(text);
    const wrapped = doc.splitTextToSize(safeText, maxWidth) as string[];
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      doc.text(line, marginX, y);
      y += lineHeight;
    }
  }

  if (customHeaderLines.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    for (const headerLine of customHeaderLines) {
      ensureSpace(6);
      const wrappedHeader = doc.splitTextToSize(stripAnyBraces(headerLine), maxWidth) as string[];
      for (const line of wrappedHeader) {
        doc.text(line, pageWidth / 2, y, {align: 'center'});
        y += 5.5;
      }
    }
    doc.setDrawColor(180);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 7;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('NOTULENSI RAPAT', marginX, y);
  y += 8;

  writeWrappedParagraph(`Judul Rapat: ${values.judul_rapat}`, 10.5, true, 5.5);
  writeWrappedParagraph(`Tanggal: ${values.tanggal_rapat}`, 10.5, false, 5.5);
  writeWrappedParagraph(`Daftar Peserta: ${values.daftar_peserta}`, 10.5, false, 5.5);
  y += 3;

  doc.setDrawColor(220);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  ensureSpace(12);
  writeWrappedParagraph('Ringkasan Pembahasan', 11.5, true, 6);
  writeWrappedParagraph(values.ringkasan_pembahasan, 10.5, false, 5.5);
  y += 4;

  ensureSpace(12);
  writeWrappedParagraph('Keputusan Rapat', 11.5, true, 6);
  writeWrappedParagraph(values.keputusan_rapat, 10.5, false, 5.5);
  y += 4;

  ensureSpace(16);
  writeWrappedParagraph('Daftar Tindak Lanjut (Action Items)', 11.5, true, 6);
  y += 1;

  if (values.actionItemsList.length === 0) {
    writeWrappedParagraph(TEMPLATE_RULES.emptyPlaceholderFallback, 10.5, false, 5.5);
  } else {
    const colTaskW = 86;
    const colPicW = 42;
    const colDeadlineW = maxWidth - colTaskW - colPicW;

    const drawTableHeader = () => {
      ensureSpace(9);
      doc.setFillColor(245, 245, 245);
      doc.setDrawColor(210);
      doc.rect(marginX, y, maxWidth, 8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Tugas', marginX + 2, y + 5.5);
      doc.text('PIC', marginX + colTaskW + 2, y + 5.5);
      doc.text('Tenggat', marginX + colTaskW + colPicW + 2, y + 5.5);
      y += 8;
    };

    drawTableHeader();

    for (const item of values.actionItemsList) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const taskLines = doc.splitTextToSize(stripAnyBraces(item.task), colTaskW - 4) as string[];
      const picLines = doc.splitTextToSize(stripAnyBraces(item.pic), colPicW - 4) as string[];
      const dlLines = doc.splitTextToSize(stripAnyBraces(item.deadline), colDeadlineW - 4) as string[];
      const maxLines = Math.max(taskLines.length, picLines.length, dlLines.length, 1);
      const rowHeight = maxLines * 5 + 4;

      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        y = 20;
        drawTableHeader();
      }

      doc.setDrawColor(210);
      doc.rect(marginX, y, colTaskW, rowHeight);
      doc.rect(marginX + colTaskW, y, colPicW, rowHeight);
      doc.rect(marginX + colTaskW + colPicW, y, colDeadlineW, rowHeight);

      taskLines.forEach((line, idx) => doc.text(line, marginX + 2, y + 5 + idx * 5));
      picLines.forEach((line, idx) => doc.text(line, marginX + colTaskW + 2, y + 5 + idx * 5));
      dlLines.forEach((line, idx) => doc.text(line, marginX + colTaskW + colPicW + 2, y + 5 + idx * 5));

      y += rowHeight;
    }
  }

  y += 10;
  ensureSpace(22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Disahkan oleh Pimpinan Rapat', marginX, y);
  doc.text('Disusun oleh Notulis', marginX + 100, y);
  y += 16;
  doc.text('(__________________________)', marginX, y);
  doc.text('(__________________________)', marginX + 100, y);

  return new Uint8Array(doc.output('arraybuffer'));
}
