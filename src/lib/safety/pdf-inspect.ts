// Initialize global mocks required by pdfjs-dist in Node.js environment
(globalThis as any).DOMMatrix = (globalThis as any).DOMMatrix || class DOMMatrix {};

if (!(Promise as any).try) {
  (Promise as any).try = function(fn: Function, ...args: any[]) {
    return new Promise((resolve) => {
      resolve(fn(...args));
    });
  };
}

if (!(Uint8Array.prototype as any).toHex) {
  (Uint8Array.prototype as any).toHex = function() {
    return Array.from(this).map((b: any) => b.toString(16).padStart(2, "0")).join("");
  };
}

if (!(Map.prototype as any).getOrInsertComputed) {
  (Map.prototype as any).getOrInsertComputed = function(key: any, computed: () => any) {
    if (this.has(key)) {
      return this.get(key);
    }
    const val = computed();
    this.set(key, val);
    return val;
  };
}

export interface PdfInspectionProfile {
  pages: number;
  encrypted: boolean;
  hasJS: boolean;
  hasForms: boolean;
  metadata: {
    producer?: string;
    creator?: string;
    creationDate?: string;
    modDate?: string;
    error?: string;
    [key: string]: any;
  };
}

export async function inspectPdf(buffer: Buffer): Promise<PdfInspectionProfile> {
  const binaryString = buffer.toString("binary");
  
  // Custom Regex scan on the raw buffer – robust fallback & catch structural tags
  const containsJS = /\/JS\b|\/JavaScript\b/i.test(binaryString);
  const containsForms = /\/AcroForm\b/i.test(binaryString);
  const containsEncrypt = /\/Encrypt\b/i.test(binaryString);

  try {
    const pdfjs = await import("pdfjs-dist");
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableWorker: true,
    } as any);

    const pdf = await loadingTask.promise;
    
    const pages = pdf.numPages;

    let runTimeHasJS = false;
    try {
      const hasActions = await pdf.hasJSActions();
      const actions = await pdf.getJSActions();
      runTimeHasJS = !!(hasActions || (actions && Object.keys(actions).length > 0));
    } catch {
      // Safe fallback
    }

    let runTimeHasForms = false;
    try {
      if (typeof pdf.getFieldObjects === "function") {
        const fields = await pdf.getFieldObjects();
        runTimeHasForms = !!(fields && Object.keys(fields).length > 0);
      }
    } catch {
      // Safe fallback
    }

    let metadataObj: any = {};
    try {
      const meta = await pdf.getMetadata();
      if (meta && meta.info) {
        const info = meta.info as any;
        metadataObj = {
          producer: info.Producer || undefined,
          creator: info.Creator || undefined,
          creationDate: info.CreationDate || undefined,
          modDate: info.ModDate || undefined,
          isAcroFormPresent: info.IsAcroFormPresent || false,
        };
        if (info.IsAcroFormPresent) {
          runTimeHasForms = true;
        }
      }
    } catch {
      // Safe fallback
    }

    return {
      pages,
      encrypted: containsEncrypt,
      hasJS: containsJS || runTimeHasJS,
      hasForms: containsForms || runTimeHasForms,
      metadata: metadataObj,
    };
  } catch (err: any) {
    const isPassword = err?.name === "PasswordException" || 
                      (err?.message && err.message.toLowerCase().includes("password")) || 
                      (err?.message && err.message.toLowerCase().includes("decrypt"));
    
    return {
      pages: 0,
      encrypted: containsEncrypt || !!isPassword,
      hasJS: containsJS,
      hasForms: containsForms,
      metadata: {
        error: err?.message || String(err),
      },
    };
  }
}
