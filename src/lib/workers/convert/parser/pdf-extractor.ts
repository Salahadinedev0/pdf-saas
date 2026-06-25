import { log } from "../../../logger.js";

// Polyfill Promise.try for modern pdfjs-dist compatibility in older Node.js runtimes
if (typeof (Promise as any).try !== "function") {
  (Promise as any).try = function<T>(fn: (...args: any[]) => T | PromiseLike<T>, ...args: any[]): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      try {
        resolve(fn(...args));
      } catch (err) {
        reject(err);
      }
    });
  };
}

export interface RawTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  fontSize: number;
}

export interface ExtractedPage {
  pageNumber: number;
  width: number;
  height: number;
  items: RawTextItem[];
}

export async function extractPdfPageLayout(fileBuffer: Buffer): Promise<ExtractedPage[]> {
  const pages: ExtractedPage[] = [];

  try {
    // Inject mock DOMMatrix for Node.js if missing
    (globalThis as any).DOMMatrix = (globalThis as any).DOMMatrix || class DOMMatrix {};

    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(fileBuffer),
      useSystemFonts: true,
      disableWorker: true,
    } as any);

    const pdf = await loadingTask.promise;
    const numPages = pdf.numPages;

    for (let pIndex = 1; pIndex <= numPages; pIndex++) {
      const page = await pdf.getPage(pIndex);
      const viewport = page.getViewport({ scale: 1.0 });
      const width = viewport.width;
      const height = viewport.height;

      const textContent = await page.getTextContent();
      const items: RawTextItem[] = textContent.items.map((item: any) => {
        // transform array: [scaleX, skewX, skewY, scaleY, translateX, translateY]
        const transform = item.transform || [1, 0, 0, 1, 0, 0];
        const x = transform[4];
        const y = transform[5];
        const itemWidth = item.width || 0;
        const itemHeight = item.height || 0;
        const fontName = item.fontName || "default";

        // Approximating fontSize from transform scales
        const fontSize = Math.round(Math.sqrt(transform[0] * transform[0] + transform[1] * transform[1])) || 10;

        return {
          str: item.str,
          x,
          y,
          width: itemWidth,
          height: itemHeight,
          fontName,
          fontSize,
        };
      });

      pages.push({
        pageNumber: pIndex,
        width,
        height,
        items,
      });
    }
  } catch (err: any) {
    log.error({ error: err.message }, "Error during exact PDF page layout extraction");
    throw err;
  }

  return pages;
}
