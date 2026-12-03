// Menyediakan validasi file .docx, pemindaian tag placeholder (termasuk XML runs terpecah), dan pembuatan contoh template .docx.

import PizZip from 'pizzip';
import {PLACEHOLDER_GUIDE, TEMPLATE_RULES} from '../config';

export interface DocxValidationResult {
  valid: boolean;
  errorMessage: string | null;
}

export interface DocxScanResult {
  valid: boolean;
  errorMessage: string | null;
  detectedTags: string[];
  recognizedTags: string[];
  customTags: string[];
}

export type NoTagFallbackMode = 'APPEND_TO_END' | 'USE_DEFAULT';

const STANDARD_TAG_SET = new Set<string>(PLACEHOLDER_GUIDE.map((item) => item.tag));

/**
 * Memvalidasi ekstensi (.docx) dan ukuran file maksimal 10 MB sebelum dibaca.
 */
export function validateDocxFileMeta(file: {name: string; size: number}): DocxValidationResult {
  const trimmedName = file.name.trim();
  const dotIndex = trimmedName.lastIndexOf('.');
  const extension = dotIndex >= 0 ? trimmedName.slice(dotIndex).toLowerCase() : '';

  const isAllowed = (TEMPLATE_RULES.allowedExtensions as readonly string[]).includes(extension);
  if (!isAllowed) {
    return {
      valid: false,
      errorMessage: TEMPLATE_RULES.messages.invalidFormat,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      errorMessage: TEMPLATE_RULES.messages.corruptDocx,
    };
  }

  if (file.size > TEMPLATE_RULES.maxFileSizeBytes) {
    return {
      valid: false,
      errorMessage: TEMPLATE_RULES.messages.exceedsSize,
    };
  }

  return {
    valid: true,
    errorMessage: null,
  };
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Menggabungkan teks tiap paragraf XML Word sehingga tag {{...}} yang terpecah di beberapa <w:r> tetap terbaca utuh.
 */
export function extractParagraphTextsFromXml(xml: string): string[] {
  const paragraphs: string[] = [];
  const paragraphRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  const textNodeRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;

  let pMatch: RegExpExecArray | null;
  while ((pMatch = paragraphRegex.exec(xml)) !== null) {
    const pContent = pMatch[1];
    let combined = '';
    let tMatch: RegExpExecArray | null;
    textNodeRegex.lastIndex = 0;
    while ((tMatch = textNodeRegex.exec(pContent)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    if (combined) {
      paragraphs.push(combined);
    }
  }

  return paragraphs;
}

/**
 * Memindai dokumen .docx (document.xml, header*.xml, footer*.xml) untuk mendeteksi semua tag {{nama_variabel}}.
 */
export function scanDocxPlaceholders(buffer: ArrayBuffer): DocxScanResult {
  try {
    const zip = new PizZip(buffer);
    const xmlPaths = Object.keys(zip.files).filter(
      (filePath) =>
        filePath === 'word/document.xml' ||
        /^word\/header\d*\.xml$/i.test(filePath) ||
        /^word\/footer\d*\.xml$/i.test(filePath)
    );

    if (!xmlPaths.includes('word/document.xml')) {
      return {
        valid: false,
        errorMessage: TEMPLATE_RULES.messages.corruptDocx,
        detectedTags: [],
        recognizedTags: [],
        customTags: [],
      };
    }

    const foundSet = new Set<string>();
    const tagRegex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

    for (const xmlPath of xmlPaths) {
      const zipEntry = zip.file(xmlPath);
      if (!zipEntry) {
        continue;
      }
      const xmlText = zipEntry.asText();
      const paragraphs = extractParagraphTextsFromXml(xmlText);
      for (const paragraph of paragraphs) {
        tagRegex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = tagRegex.exec(paragraph)) !== null) {
          foundSet.add(`{{${match[1]}}}`);
        }
      }
    }

    const detectedTags = Array.from(foundSet);
    const recognizedTags = detectedTags.filter((tag) => STANDARD_TAG_SET.has(tag));
    const customTags = detectedTags.filter((tag) => !STANDARD_TAG_SET.has(tag));

    return {
      valid: true,
      errorMessage: null,
      detectedTags,
      recognizedTags,
      customTags,
    };
  } catch {
    return {
      valid: false,
      errorMessage: TEMPLATE_RULES.messages.corruptDocx,
      detectedTags: [],
      recognizedTags: [],
      customTags: [],
    };
  }
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildParagraphXml(text: string, options?: {bold?: boolean; fontSizeHalfPt?: number; spacingAfter?: number}): string {
  const boldXml = options?.bold ? '<w:b/>' : '';
  const sizeXml = options?.fontSizeHalfPt
    ? `<w:sz w:val="${options.fontSizeHalfPt}"/><w:szCs w:val="${options.fontSizeHalfPt}"/>`
    : '<w:sz w:val="22"/><w:szCs w:val="22"/>';
  const spacingXml =
    options?.spacingAfter !== undefined
      ? `<w:pPr><w:spacing w:after="${options.spacingAfter}"/></w:pPr>`
      : '<w:pPr><w:spacing w:after="120"/></w:pPr>';

  const lines = text.split('\n');
  const runsXml = lines
    .map((line, index) => {
      const br = index > 0 ? '<w:br/>' : '';
      return `${br}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`;
    })
    .join('');

  return `<w:p>${spacingXml}<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${boldXml}${sizeXml}</w:rPr>${runsXml}</w:r></w:p>`;
}

/**
 * Menghasilkan file .docx template standar bawaan yang berisi keenam placeholder notulensi.
 */
export function createDefaultDocxUint8Array(): Uint8Array {
  const zip = new PizZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`
  );

  const paragraphs = [
    buildParagraphXml('KOP SURAT ORGANISASI (Ganti sesuai organisasi Anda)', {bold: true, fontSizeHalfPt: 24, spacingAfter: 60}),
    buildParagraphXml('NOTULENSI RAPAT', {bold: true, fontSizeHalfPt: 28, spacingAfter: 200}),
    buildParagraphXml('Judul Rapat: {{judul_rapat}}', {bold: true}),
    buildParagraphXml('Tanggal Pelaksanaan: {{tanggal_rapat}}'),
    buildParagraphXml('Daftar Peserta: {{daftar_peserta}}', {spacingAfter: 200}),
    buildParagraphXml('Ringkasan Pembahasan', {bold: true, fontSizeHalfPt: 24, spacingAfter: 80}),
    buildParagraphXml('{{ringkasan_pembahasan}}', {spacingAfter: 200}),
    buildParagraphXml('Keputusan Rapat', {bold: true, fontSizeHalfPt: 24, spacingAfter: 80}),
    buildParagraphXml('{{keputusan_rapat}}', {spacingAfter: 200}),
    buildParagraphXml('Daftar Tindak Lanjut (Action Items)', {bold: true, fontSizeHalfPt: 24, spacingAfter: 80}),
    buildParagraphXml('{{action_items}}', {spacingAfter: 280}),
    buildParagraphXml('Disahkan oleh Pimpinan Rapat                          Disusun oleh Notulis', {spacingAfter: 400}),
    buildParagraphXml('(__________________________)                          (__________________________)'),
  ].join('\n');

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  return zip.generate({type: 'uint8array'});
}
