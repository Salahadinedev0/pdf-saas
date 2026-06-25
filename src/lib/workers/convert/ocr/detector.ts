import { ExtractedPage } from "../parser/pdf-extractor.js";

export interface OcrDetection {
  isScanned: boolean; // True if the whole document counts as overall "scanned" (<50 average char/page on first 3 pages)
  pagesToOcr: number[]; // Page numbers (1-based) that need OCR
}

/**
 * Heuristic detector for scanned vs native or hybrid PDFs.
 * Plugs into the background document conversion pipeline.
 */
export function detectPdfOcrNeeds(pages: ExtractedPage[]): OcrDetection {
  if (pages.length === 0) {
    return { isScanned: false, pagesToOcr: [] };
  }

  // 1. Analyze first 3 pages for global scan detection
  const samplePages = pages.slice(0, 3);
  let totalChars = 0;
  for (const p of samplePages) {
    for (const item of p.items) {
      totalChars += (item.str || "").length;
    }
  }
  const avgChars = totalChars / samplePages.length;
  const isScanned = avgChars < 50;

  const pagesToOcr: number[] = [];
  if (isScanned) {
    // Scanned document -> process OCR for all pages
    for (const p of pages) {
      pagesToOcr.push(p.pageNumber);
    }
  } else {
    // Hybrid mode -> selectively OCR only pages that lack proper extractable text
    for (const p of pages) {
      let pageChars = 0;
      for (const item of p.items) {
        pageChars += (item.str || "").length;
      }
      if (pageChars < 50) {
        pagesToOcr.push(p.pageNumber);
      }
    }
  }

  return { isScanned, pagesToOcr };
}
