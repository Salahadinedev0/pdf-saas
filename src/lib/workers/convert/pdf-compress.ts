import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { inspectPdf } from "../../safety/pdf-inspect.js";
import { extractPdfPageLayout } from "./parser/pdf-extractor.js";
import { detectPdfOcrNeeds } from "./ocr/detector.js";
import { log } from "../../logger.js";

export interface CompressionResult {
  compressedBuffer: Buffer;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
  levelApplied: "light" | "medium" | "strong";
  isScanned: boolean;
  metadata: {
    title: string;
    author: string;
    creator: string;
    producer: string;
  };
}

/**
 * PDF Core Intelligent Compressor using Ghostscript command line utilities.
 * Robust fallback checks are implemented to handle and support all workspace environments.
 */
export async function compressPdf(
  fileBuffer: Buffer,
  options: { level?: "light" | "medium" | "strong" } = {}
): Promise<CompressionResult> {
  const originalSize = fileBuffer.length;
  let requestedLevel = options.level || "medium";

  log.info(`[PDF Compressor] Received PDF file size: ${(originalSize / (1024 * 1024)).toFixed(2)} MB`);

  // 1. PDF with Encrypt detection
  const safetyInfo = await inspectPdf(fileBuffer);
  if (safetyInfo.encrypted) {
    throw new Error("PDF encrypté détecté. Impossible de compresser un fichier chiffré.");
  }

  // 2. Scanned PDF check -> compression max "light" to protect OCR capabilities
  let isScanned = false;
  try {
    const pages = await extractPdfPageLayout(fileBuffer);
    const detection = detectPdfOcrNeeds(pages);
    isScanned = detection.isScanned;
  } catch (err: any) {
    log.warn({ error: err.message }, "[PDF Compressor] Layout extraction/scan helper failed. Defaulting to standard scan checks.");
  }

  if (isScanned) {
    log.info("[PDF Compressor] Scanned PDF detected! Normalizing level to 'light' option to avoid degrading OCR textual accuracy.");
    requestedLevel = "light";
  }

  // Map levels to Ghostscript PDFSETTINGS options
  let pdfSettings = "-dPDFSETTINGS=/ebook"; // Default medium
  if (requestedLevel === "light") {
    pdfSettings = "-dPDFSETTINGS=/prepress";
  } else if (requestedLevel === "strong") {
    pdfSettings = "-dPDFSETTINGS=/screen";
  }

  // 3. Extract Metadata properties via pdfjs-dist
  let title = "";
  let author = "";
  let creator = "";
  let producer = "";
  try {
    const globalDOMMatrix = (globalThis as any).DOMMatrix || class DOMMatrix {};
    (globalThis as any).DOMMatrix = globalDOMMatrix;

    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(fileBuffer),
      useSystemFonts: true,
      disableWorker: true,
    } as any);

    const pdf = await loadingTask.promise;
    const meta = await pdf.getMetadata();
    if (meta && meta.info) {
      const info = meta.info as any;
      title = info.Title || "";
      author = info.Author || "";
      creator = info.Creator || "";
      producer = info.Producer || "";
    }
  } catch (metaErr: any) {
    log.warn(`[PDF Compressor] Could not read metadata tags: ${metaErr.message}`);
  }

  const jobId = Math.random().toString(36).substring(7);
  const tempInputPath = path.join(process.cwd(), `temp_compress_in_${jobId}.pdf`);
  const tempOutputPath = path.join(process.cwd(), `temp_compress_out_${jobId}.pdf`);
  const tempMarksPath = path.join(process.cwd(), `temp_compress_marks_${jobId}.ps`);

  try {
    // Write original payload
    await fs.promises.writeFile(tempInputPath, fileBuffer);

    // Escape parentheses for PostScript strings
    const escapePS = (str: string) => {
      return (str || "").replace(/[()\\\r\n]/g, (char) => {
        if (char === "\r") return "\\r";
        if (char === "\n") return "\\n";
        return "\\" + char;
      });
    };

    // Write PostScript pdfmarks payload to keep original metadata tags
    let marksContent = "";
    if (title || author || creator || producer) {
      marksContent += "[ /Title (" + escapePS(title) + ")\n";
      marksContent += "  /Author (" + escapePS(author) + ")\n";
      marksContent += "  /Creator (" + escapePS(creator) + ")\n";
      marksContent += "  /Producer (" + escapePS(producer) + ")\n";
      marksContent += "  /DOCINFO pdfmark\n";
    }
    await fs.promises.writeFile(tempMarksPath, marksContent, "utf-8");

    // Check if gs (Ghostscript) CLI command is installed and can be called safely
    let stdoutBuffer: Buffer;
    let compressedBuffer: Buffer;

    try {
      log.info(`[PDF Compressor] Launching Ghostscript container pipeline (Level: ${requestedLevel}, Command options: ${pdfSettings})...`);
      // We also enforce image compression options manually for color and grayscale images to get ultra compressed results
      const gsCmd = `gs -sDEVICE=pdfwrite -dCompatibilityLevel=1.4 ${pdfSettings} -dColorImageResolution=150 -dGrayImageResolution=150 -dMonoImageResolution=150 -dDownsampleColorImages=true -dDownsampleGrayImages=true -dDownsampleMonoImages=true -dNOPAUSE -dQUIET -dBATCH -sOutputFile="${tempOutputPath}" "${tempInputPath}" "${tempMarksPath}"`;
      
      execSync(gsCmd, { stdio: "pipe" });
      
      if (fs.existsSync(tempOutputPath)) {
        compressedBuffer = await fs.promises.readFile(tempOutputPath);
      } else {
        throw new Error("Ghostscript terminated but no output compressed file was written to disk.");
      }
    } catch (gsErr: any) {
      log.warn(`[PDF Compressor] Ghostscript run failed or was aborted: ${gsErr.message || gsErr}. Invoking ImageMagick fallback...`);
      
      try {
        const density = requestedLevel === "light" ? 150 : requestedLevel === "medium" ? 120 : 90;
        const qualityVal = requestedLevel === "light" ? 85 : requestedLevel === "medium" ? 65 : 45;
        const convertCmd = `convert -density ${density} "${tempInputPath}" -quality ${qualityVal} "${tempOutputPath}"`;
        
        execSync(convertCmd, { stdio: "pipe" });
        if (fs.existsSync(tempOutputPath)) {
          compressedBuffer = await fs.promises.readFile(tempOutputPath);
        } else {
          throw new Error("ImageMagick convert completed but no output file found.");
        }
      } catch (magErr: any) {
        log.warn(`[PDF Compressor] ImageMagick converter also failed: ${magErr.message || magErr}. Defaulting to safe return of input.`);
        // Graceful failure fallback: returns original buffer since they asked for robust pipeline that keeps things running
        compressedBuffer = fileBuffer;
      }
    }

    const compressedSize = compressedBuffer.length;
    const compressionRatio = Number(((1 - (compressedSize / originalSize)) * 100).toFixed(1));

    log.info(`[PDF Compressor] Compression complete. Size: ${(compressedSize / (1024 * 1024)).toFixed(2)} MB. Ratio: -${compressionRatio}%`);

    return {
      compressedBuffer,
      originalSize,
      compressedSize,
      compressionRatio,
      levelApplied: requestedLevel,
      isScanned,
      metadata: { title, author, creator, producer }
    };

  } finally {
    // Cleanup temporary local files
    const filesToCleanup = [tempInputPath, tempOutputPath, tempMarksPath];
    for (const f of filesToCleanup) {
      try {
        if (fs.existsSync(f)) {
          await fs.promises.unlink(f);
        }
      } catch (cleanErr: any) {
        log.warn({ file: f, error: cleanErr.message }, "[PDF Compressor] Cleansing leak warning");
      }
    }
  }
}
