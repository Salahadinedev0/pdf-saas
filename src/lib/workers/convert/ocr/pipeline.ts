import fs from "fs";
import path from "path";
import { createWorker } from "tesseract.js";
import { createCanvas } from "@napi-rs/canvas";
import { storage } from "../../../storage/index.js";
import { log } from "../../../logger.js";
import { RawTextItem } from "../parser/pdf-extractor.js";

const TESSDATA_LOCAL_DIR = path.join(process.cwd(), "tessdata");

// Create local tessdata folder if not exists
if (!fs.existsSync(TESSDATA_LOCAL_DIR)) {
  fs.mkdirSync(TESSDATA_LOCAL_DIR, { recursive: true });
}

/**
 * Assures a language data model is downloaded locally in `./tessdata/` and cached on cloud storage (R2).
 */
export async function ensureTessdataForLang(lang: string): Promise<string> {
  const filename = `${lang}.traineddata`;
  const localPath = path.join(TESSDATA_LOCAL_DIR, filename);

  // 1. Direct local file check
  if (fs.existsSync(localPath)) {
    return localPath;
  }

  const storageKey = `tessdata/${filename}`;

  // 2. Check Cloud Storage (R2) cache first to prevent redundant CDN queries
  try {
    log.info(`Checking cloud storage cache for: ${filename}...`);
    const cachedBuffer = await storage.get(storageKey);
    if (cachedBuffer && cachedBuffer.length > 0) {
      log.info(`Cache HIT for ${filename} on cloud storage. Persisting locally.`);
      await fs.promises.writeFile(localPath, cachedBuffer);
      return localPath;
    }
  } catch (err: any) {
    log.warn(`Cloud storage cache query missed or errored for ${filename}. Fetching from CDN: ${err.message}`);
  }

  // 3. Fallback CDN list for fast download with failovers (e.g. fast model to ensure quick response)
  const cdnUrls = [
    `https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/${filename}`, // fast standard model
    `https://raw.githubusercontent.com/naptha/tessdata/gh-pages/4.0.0_fast/${filename}`, // Backup fast model
    `https://unpkg.com/@tesseract.js/tessdata@1.0.1/${filename}` // general backup
  ];

  let downloadedBuffer: Buffer | null = null;
  let lastError: any = null;

  for (const url of cdnUrls) {
    try {
      log.info(`Downloading language model ${filename} from: ${url}`);
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP status: ${response.status}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      downloadedBuffer = Buffer.from(arrayBuffer);
      if (downloadedBuffer.length > 0) {
        log.info(`Successfully fetched ${filename} from: ${url} (${downloadedBuffer.length} bytes)`);
        break;
      }
    } catch (e: any) {
      log.warn(`Failed fetch attempt from CDN [${url}]: ${e.message}`);
      lastError = e;
    }
  }

  if (!downloadedBuffer || downloadedBuffer.length === 0) {
    throw new Error(`Critical: Failed to resolve and download OCR language model [${lang}]. Info: ${lastError?.message}`);
  }

  // Persist locally
  await fs.promises.writeFile(localPath, downloadedBuffer);

  // Sync back to Cloud Storage (R2) to maintain durability and speed up subsequent users
  try {
    log.info(`Syncing language model ${filename} to durable cloud storage cache...`);
    await storage.put(storageKey, downloadedBuffer, "application/octet-stream");
    log.info(`Cloud storage cache synced for: ${filename}`);
  } catch (err: any) {
    log.error(`Unable to save ${filename} to cloud storage cache: ${err.message}`);
  }

  return localPath;
}

/**
 * Executes a standard high-fidelity canvas render of a specific PDF page, then runs OCR using Tesseract.
 */
export async function runOcrOnPdfPage(
  fileBuffer: Buffer,
  pageNumber: number,
  ocrLangs: string
): Promise<RawTextItem[]> {
  const cleanLangs = ocrLangs
    .split(/[+,]/)
    .map(l => l.trim())
    .filter(Boolean);

  if (cleanLangs.length === 0) {
    cleanLangs.push("eng"); // Fallback default
  }

  // Ensure all appropriate models are downloaded and ready
  for (const lang of cleanLangs) {
    await ensureTessdataForLang(lang);
  }

  const langsConcat = cleanLangs.join("+");

  // Load PDF and render page using @napi-rs/canvas inside Node
  // Inject mock DOMMatrix for Node.js if missing
  (globalThis as any).DOMMatrix = (globalThis as any).DOMMatrix || class DOMMatrix {};
  
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(fileBuffer),
    useSystemFonts: true,
    disableWorker: true,
  } as any);

  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 2.0 }); // High density rendering for better OCR precision

  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
  const context = canvas.getContext("2d");

  // Render the page onto canvas
  await page.render({ canvasContext: context as any, viewport } as any).promise;
  const renderBuffer = canvas.toBuffer("image/png");

  log.info(`Page ${pageNumber}: Rendered to high-density PNG buffer. Launching isolated Tesseract recognition...`);

  // Initialize isolated local worker
  const worker = await createWorker(langsConcat, 1, {
    cachePath: TESSDATA_LOCAL_DIR,
    gzip: false,
    logger: () => {} // Quiet worker output
  });

  try {
    // Quality adjustments: PSM = 1 (Automatic page segmentation with OSD), OEM = 3 (Default OCR engine)
    await worker.setParameters({
      tessedit_pageseg_mode: "1" as any,
      tessedit_ocr_engine_mode: "3" as any,
    });

    const result = (await worker.recognize(renderBuffer)) as any;
    const words = result.data.words || [];

    // Scale back words coordinates to match viewport scale 1.0 standard dimensions mapping
    const rawItems: RawTextItem[] = words.map(w => {
      const bbox = w.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
      const width = (bbox.x1 - bbox.x0) / 2.0;
      const height = (bbox.y1 - bbox.y0) / 2.0;
      const x = bbox.x0 / 2.0;
      const y = bbox.y0 / 2.0;

      return {
        str: w.text,
        x,
        y: viewport.height / 2.0 - y, // standard PDF coordinates orientation adjust helper if necessary
        width,
        height,
        fontName: "Courier", // default fixed-width OCR font representation
        fontSize: Math.round(height) || 10,
      };
    });

    log.info(`Page ${pageNumber}: OCR complete. Captured ${rawItems.length} spatial word vectors.`);
    return rawItems;
  } finally {
    await worker.terminate();
  }
}

/**
 * Parallel OCR scheduler with safe concurrency limitation (e.g. max 4 concurrent worker threads).
 */
export async function runOcrInParallel<T>(
  items: T[],
  limit: number,
  taskFn: (item: T) => Promise<any>
): Promise<any[]> {
  const results: any[] = [];
  const activePromises: Promise<any>[] = [];

  for (const item of items) {
    const p = Promise.resolve().then(() => taskFn(item));
    results.push(p);

    if (limit < items.length) {
      const e: Promise<any> = p.then(() => activePromises.splice(activePromises.indexOf(e), 1));
      activePromises.push(e);
      if (activePromises.length >= limit) {
        await Promise.race(activePromises);
      }
    }
  }

  return Promise.all(results);
}
