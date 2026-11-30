import path from 'node:path';
import mammoth from 'mammoth';
import { AppError } from '../middleware/errorHandler.ts';

export const MAX_SOURCE_CHARS = 20_000;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_EXTS = new Set(['.txt', '.md', '.docx', '.pdf']);

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  try {
    const mod = (await import('pdf-parse')) as unknown as {
      PDFParse?: new (opts: { data: Uint8Array | Buffer }) => {
        getText: () => Promise<{ text?: string }>;
        destroy?: () => Promise<void>;
      };
      default?: (data: Buffer) => Promise<{ text?: string }>;
    };

    if (typeof mod.PDFParse === 'function') {
      const parser = new mod.PDFParse({ data: new Uint8Array(buffer) });
      try {
        const result = await parser.getText();
        return result?.text ?? '';
      } finally {
        if (typeof parser.destroy === 'function') {
          await parser.destroy().catch(() => undefined);
        }
      }
    }

    if (typeof mod.default === 'function') {
      const result = await mod.default(buffer);
      return result?.text ?? '';
    }

    throw new AppError(500, 'PDF text extractor is unavailable.');
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      400,
      'Could not read this PDF file. Please upload a valid text-based PDF, .docx, .txt, or paste the chapter text directly.'
    );
  }
}

export async function extractSourceTextFromFile(file: Express.Multer.File): Promise<{ text: string; title: string }> {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new AppError(400, 'The uploaded file is empty. Please choose a file with chapter text or paste text directly.');
  }
  if (file.size > MAX_UPLOAD_BYTES || file.buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppError(400, 'File is larger than 2 MB. Please upload a smaller file or paste the chapter text directly.');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    throw new AppError(
      400,
      `Unsupported file type "${ext || 'unknown'}". Please upload a .txt, .md, .docx, or text-based .pdf file.`
    );
  }

  let extracted = '';
  if (ext === '.txt' || ext === '.md') {
    extracted = file.buffer.toString('utf8');
  } else if (ext === '.docx') {
    try {
      const res = await mammoth.extractRawText({ buffer: file.buffer });
      extracted = res.value ?? '';
    } catch {
      throw new AppError(
        400,
        'Could not read this Word (.docx) document. Please check the file or paste the chapter text directly.'
      );
    }
  } else if (ext === '.pdf') {
    extracted = await extractPdfText(file.buffer);
    const stripped = extracted.replace(/\s+/g, '');
    if (stripped.length < 40) {
      throw new AppError(
        400,
        'This PDF looks like a scanned image with no selectable text. Please upload a text-based PDF, a .docx/.txt file, or paste the chapter text directly.'
      );
    }
  }

  const clean = normalizeExtractedText(extracted);
  if (clean.length < 20) {
    throw new AppError(400, 'The file does not contain enough text (at least 20 characters needed). Please paste or upload more chapter text.');
  }
  if (clean.length > MAX_SOURCE_CHARS) {
    throw new AppError(
      400,
      `The extracted text has ${clean.length.toLocaleString()} characters, which exceeds the 20,000-character limit. Please split the chapter or trim extra pages.`
    );
  }

  const baseName = path.basename(file.originalname || 'Chapter source', ext).trim() || 'Chapter source';
  return { text: clean, title: baseName.slice(0, 140) };
}
