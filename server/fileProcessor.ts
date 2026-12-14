import fs from 'node:fs/promises';
import path from 'node:path';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { PDFParse } from 'pdf-parse';

export const SUPPORTED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.txt',
  '.csv',
  '.xlsx',
  '.pptx',
  '.md',
]);

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export async function extractTextFromFile(filePath: string, extension: string): Promise<string> {
  const ext = extension.toLowerCase();
  const buffer = await fs.readFile(filePath);

  if (ext === '.txt' || ext === '.md') {
    return cleanExtractedText(buffer.toString('utf-8'));
  }

  if (ext === '.csv') {
    const csvText = buffer.toString('utf-8');
    const lines = csvText.split(/\r?\n/).filter(Boolean);
    if (lines.length === 0) return '';
    const headers = lines[0].split(',').map((h) => h.trim());
    const formatted = lines.slice(1).map((line, idx) => {
      const cells = line.split(',').map((c) => c.trim());
      const pairs = headers.map((h, i) => `${h}: ${cells[i] ?? ''}`).join(' | ');
      return `Row ${idx + 1}: ${pairs}`;
    });
    return cleanExtractedText([`Columns: ${headers.join(', ')}`, ...formatted].join('\n'));
  }

  if (ext === '.pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return cleanExtractedText(result.text || '');
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    return cleanExtractedText(result.value || '');
  }

  if (ext === '.xlsx') {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const parts: string[] = [];
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      if (csv.trim()) {
        parts.push(`Sheet: ${sheetName}\n${csv}`);
      }
    }
    return cleanExtractedText(parts.join('\n\n'));
  }

  if (ext === '.pptx') {
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
        const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
        return numA - numB;
      });

    const slidesText: string[] = [];
    for (const slideName of slideFiles) {
      const xml = await zip.files[slideName].async('text');
      const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) =>
        m[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'"),
      );
      if (matches.length > 0) {
        const slideNum = slideName.match(/slide(\d+)\.xml/i)?.[1] || '';
        slidesText.push(`Slide ${slideNum}: ${matches.join(' ')}`);
      }
    }
    return cleanExtractedText(slidesText.join('\n\n'));
  }

  throw new Error(`Unsupported file extension: ${path.extname(filePath) || extension}`);
}
