import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";

// Size limit in MegaBytes from environment value (default 50MB)
const MAX_SIZE_MB = Number(process.env.MAX_UPLOAD_SIZE_MB || 50);
export const MAX_FILE_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

export const uploadRequestSchema = z.object({
  size: z.number().max(MAX_FILE_SIZE_BYTES, {
    message: `File size exceeds the configured limit of ${MAX_SIZE_MB}MB`
  }),
  originalName: z.string().min(1, "File name cannot be empty"),
  mimetype: z.string().optional()
});

export interface MagicBytesResult {
  mimeType: string;
  extension: "pdf" | "png" | "jpeg" | "zip" | "docx" | "xlsx";
  allowedTargets: string[];
}

/**
 * Validates file magic bytes against standard headers to avoid spoofed extension uploads.
 * Allowed formats: PDF, JPEG, PNG, ZIP (DOCX/XLSX also have identical PKZIP headers).
 */
export async function validateMagicBytes(filePath: string, clientName: string): Promise<MagicBytesResult> {
  const ext = path.extname(clientName).toLowerCase();
  let handle: fs.FileHandle | null = null;
  
  try {
    handle = await fs.open(filePath, "r");
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buffer, 0, 12, 0);

    if (bytesRead < 4) {
      throw new Error("Invalid file content: Empty or corrupted file structure");
    }

    const hex = buffer.subarray(0, bytesRead).toString("hex").toUpperCase();

    // 1. PDF Signatures (usually '25 50 44 46') '%PDF'
    if (hex.startsWith("25504446")) {
      return {
        mimeType: "application/pdf",
        extension: "pdf",
        allowedTargets: ["docx", "png", "jpeg", "txt"]
      };
    }

    // 2. PNG Signatures ('89 50 4E 47 0D 0A 1A 0A')
    if (hex.startsWith("89504E47")) {
      return {
        mimeType: "image/png",
        extension: "png",
        allowedTargets: ["pdf", "jpeg"]
      };
    }

    // 3. JPEG/JPG Signatures ('FF D8 FF')
    if (hex.startsWith("FFD8FF")) {
      return {
        mimeType: "image/jpeg",
        extension: "jpeg",
        allowedTargets: ["pdf", "png"]
      };
    }

    // 4. PKZIP Signatures ('50 4B 03 04') - used by standards ZIP, DOCX, XLSX
    if (hex.startsWith("504B0304") || hex.startsWith("504B0506") || hex.startsWith("504B0708")) {
      if (ext === ".docx") {
        return {
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          extension: "docx",
          allowedTargets: ["pdf", "txt"]
        };
      }
      if (ext === ".xlsx") {
        return {
          mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          extension: "xlsx",
          allowedTargets: ["pdf", "csv"]
        };
      }
      return {
        mimeType: "application/zip",
        extension: "zip",
        allowedTargets: ["pdf"]
      };
    }

    throw new Error(`File structure magic bytes mismatch: File type not supported. Signature detected: [${hex.substring(0, 8)}]`);
  } finally {
    if (handle) {
      await handle.close();
    }
  }
}
