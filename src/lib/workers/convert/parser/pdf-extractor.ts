import { log } from "../../../logger.js";
import type { ExtractedImage, ExtractedPage, RawTextItem } from "./types.js";

export type { ExtractedImage, ExtractedPage, RawTextItem };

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

function multiplyMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function transformPoint(m: number[], x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function isUniformColorImage(rgba: Uint8ClampedArray, width: number, height: number): boolean {
  const totalPixels = width * height;
  if (totalPixels === 0) return true;
  const step = Math.max(1, Math.floor(totalPixels / 150));
  const r0 = rgba[0];
  const g0 = rgba[1];
  const b0 = rgba[2];
  const a0 = rgba[3];

  let matching = 0;
  let sampled = 0;
  for (let p = 0; p < totalPixels; p += step) {
    const idx = p * 4;
    sampled++;
    if (
      Math.abs(rgba[idx] - r0) <= 6 &&
      Math.abs(rgba[idx + 1] - g0) <= 6 &&
      Math.abs(rgba[idx + 2] - b0) <= 6 &&
      Math.abs(rgba[idx + 3] - a0) <= 6
    ) {
      matching++;
    }
  }
  return sampled > 0 && matching / sampled >= 0.985;
}

function getPdfObjAsync(store: any, name: string, timeoutMs = 1500): Promise<any> {
  return new Promise((resolve) => {
    if (!store) return resolve(null);
    try {
      if (typeof store.has === "function" && store.has(name)) {
        return resolve(store.get(name));
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, timeoutMs);

      store.get(name, (obj: any) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(obj);
        }
      });
    } catch {
      resolve(null);
    }
  });
}

async function decodeNodePdfJsImageToPng(
  imgObj: any,
  createCanvasFn: any
): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  if (!imgObj || !imgObj.width || !imgObj.height) return null;
  const width = imgObj.width;
  const height = imgObj.height;
  if (width < 20 || height < 20) return null;

  const canvas = createCanvasFn(width, height);
  const ctx = canvas.getContext("2d");

  if (imgObj.bitmap) {
    ctx.drawImage(imgObj.bitmap, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    if (isUniformColorImage(imgData.data, width, height)) return null;
  } else if (imgObj.data) {
    const raw: Uint8Array | Uint8ClampedArray = imgObj.data;
    const rgba = new Uint8ClampedArray(width * height * 4);
    const expectedRgba = width * height * 4;
    const expectedRgb = width * height * 3;

    if (imgObj.kind === 3 || raw.length === expectedRgba) {
      rgba.set(raw.subarray(0, expectedRgba));
    } else if (imgObj.kind === 2 || raw.length === expectedRgb) {
      for (let i = 0, j = 0; i < expectedRgb; i += 3, j += 4) {
        rgba[j] = raw[i];
        rgba[j + 1] = raw[i + 1];
        rgba[j + 2] = raw[i + 2];
        rgba[j + 3] = 255;
      }
    } else if (imgObj.kind === 1) {
      const bytesPerRow = Math.ceil(width / 8);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const byteIdx = y * bytesPerRow + (x >> 3);
          const bit = (raw[byteIdx] >> (7 - (x & 7))) & 1;
          const val = bit ? 255 : 0;
          const dst = (y * width + x) * 4;
          rgba[dst] = val;
          rgba[dst + 1] = val;
          rgba[dst + 2] = val;
          rgba[dst + 3] = 255;
        }
      }
    } else {
      return null;
    }

    if (isUniformColorImage(rgba, width, height)) return null;
    const imageData = ctx.createImageData(width, height);
    imageData.data.set(rgba);
    ctx.putImageData(imageData, 0, 0);
  } else {
    return null;
  }

  const pngBuffer: Buffer = canvas.toBuffer("image/png");
  return { data: new Uint8Array(pngBuffer), width, height };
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
        const transform = item.transform || [1, 0, 0, 1, 0, 0];
        const x = transform[4];
        const y = transform[5];
        const itemWidth = item.width || 0;
        const itemHeight = item.height || 0;
        const fontName = item.fontName || "default";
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

      // Extract embedded images on the page if any
      const images: ExtractedImage[] = [];
      try {
        const OPS = pdfjs.OPS;
        const opList = await page.getOperatorList();
        const hasImageOps =
          OPS &&
          opList?.fnArray?.some(
            (fn: number) =>
              fn === OPS.paintImageXObject ||
              fn === OPS.paintInlineImageXObject ||
              fn === OPS.paintImageXObjectRepeat
          );

        if (hasImageOps) {
          const { createCanvas } = await import("@napi-rs/canvas");
          const offViewport = page.getViewport({ scale: 0.25 });
          const offCanvas = createCanvas(
            Math.max(1, Math.round(offViewport.width)),
            Math.max(1, Math.round(offViewport.height))
          );
          const offCtx = offCanvas.getContext("2d");
          await page.render({ canvasContext: offCtx as any, viewport: offViewport } as any).promise;

          const ctmStack: number[][] = [];
          let ctm = [1, 0, 0, 1, 0, 0];
          let imgCounter = 0;

          for (let i = 0; i < opList.fnArray.length; i++) {
            const fn = opList.fnArray[i];
            const args = opList.argsArray[i];

            if (fn === OPS.save) {
              ctmStack.push([...ctm]);
            } else if (fn === OPS.restore) {
              ctm = ctmStack.pop() || [1, 0, 0, 1, 0, 0];
            } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
              ctm = multiplyMatrix(ctm, args);
            } else if (fn === OPS.paintFormXObjectBegin) {
              ctmStack.push([...ctm]);
              if (Array.isArray(args?.[0]) && args[0].length >= 6) {
                ctm = multiplyMatrix(ctm, args[0]);
              }
            } else if (fn === OPS.paintFormXObjectEnd) {
              ctm = ctmStack.pop() || [1, 0, 0, 1, 0, 0];
            } else if (
              fn === OPS.paintImageXObject ||
              fn === OPS.paintInlineImageXObject ||
              fn === OPS.paintImageXObjectRepeat
            ) {
              const corners = [
                transformPoint(ctm, 0, 0),
                transformPoint(ctm, 1, 0),
                transformPoint(ctm, 0, 1),
                transformPoint(ctm, 1, 1),
              ];
              const minX = Math.min(...corners.map((c) => c.x));
              const maxX = Math.max(...corners.map((c) => c.x));
              const minY = Math.min(...corners.map((c) => c.y));
              const maxY = Math.max(...corners.map((c) => c.y));
              const displayW = Math.abs(maxX - minX);
              const displayH = Math.abs(maxY - minY);

              if (displayW < 18 || displayH < 18) continue;

              let rawImgObj: any = null;
              let imgName = `image_p${pIndex}_${++imgCounter}`;

              if (fn === OPS.paintInlineImageXObject) {
                rawImgObj = args?.[0];
              } else {
                const objId = args?.[0];
                if (typeof objId === "string") {
                  imgName = objId;
                  rawImgObj =
                    (await getPdfObjAsync(page.objs, objId)) ||
                    (await getPdfObjAsync(page.commonObjs, objId));
                }
              }

              const decoded = await decodeNodePdfJsImageToPng(rawImgObj, createCanvas);
              if (decoded) {
                images.push({
                  id: `p${pIndex}_img_${imgCounter}`,
                  name: imgName,
                  mimeType: "image/png",
                  data: decoded.data,
                  naturalWidth: decoded.width,
                  naturalHeight: decoded.height,
                  width: Math.round(displayW),
                  height: Math.round(displayH),
                  x: minX,
                  y: maxY,
                });
              }
            }
          }
        }
      } catch (imgErr: any) {
        log.warn({ page: pIndex, error: imgErr?.message }, "Non-fatal PDF image extraction warning");
      }

      pages.push({
        pageNumber: pIndex,
        width,
        height,
        items,
        images,
      });
    }
  } catch (err: any) {
    log.error({ error: err.message }, "Error during exact PDF page layout extraction");
    throw err;
  }

  return pages;
}
