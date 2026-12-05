// Validates a manuscript before upload:
//  1. must be a PDF by name/type (no DOCX, images, etc.)
//  2. must REALLY be a PDF (file starts with "%PDF-"), so a photo or .exe renamed to .pdf is rejected
//  3. must contain real text, so a photo / scan saved or converted to PDF is rejected

export const MAX_MANUSCRIPT_BYTES = 25 * 1024 * 1024;
const MIN_TEXT_CHARS = 100; // a real paper has far more than this

async function hasPdfHeader(file) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = String.fromCharCode(...head);
  return text.includes('%PDF-'); // the spec allows a few bytes before the header
}

async function textLength(file) {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let total = 0;
  const pages = Math.min(doc.numPages, 5); // the first pages are enough
  for (let i = 1; i <= pages && total < MIN_TEXT_CHARS; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    total += content.items.map((it) => it.str || '').join('').replace(/\s+/g, '').length;
  }
  await doc.destroy();
  return total;
}

// Resolves to an error message, or '' when the file is OK.
export async function validateManuscript(file) {
  if (!file) return 'Choose a PDF file.';
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return 'Only PDF files are accepted.';
  if (file.size > MAX_MANUSCRIPT_BYTES) return 'The file is over 25 MB.';
  if (file.size === 0) return 'The file is empty.';

  try {
    if (!(await hasPdfHeader(file))) return 'This is not a real PDF file (it may be an image or another file renamed to .pdf).';
  } catch {
    return 'Could not read the file. Please try again.';
  }

  try {
    if ((await textLength(file)) < MIN_TEXT_CHARS) {
      return 'This PDF has no readable text. Photos or images saved as PDF are not accepted. Upload your manuscript as a text-based PDF.';
    }
  } catch {
    return 'This PDF is damaged, password-protected or unreadable. Please upload a valid manuscript PDF.';
  }
  return '';
}
