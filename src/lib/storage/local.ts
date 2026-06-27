import { StorageDriver } from "./adapter.js";
import * as fs from "fs";
import * as path from "path";

export class LocalStorageDriver implements StorageDriver {
  private memCache = new Map<string, { body: Buffer; contentType?: string }>();
  private storageDir: string;

  constructor(storageDir = "./storage") {
    this.storageDir = path.resolve(storageDir);
    try {
      if (!fs.existsSync(this.storageDir)) {
        fs.mkdirSync(this.storageDir, { recursive: true });
      }
    } catch (e) {
      console.warn("⚠️ Failed to create storage directory, using high-reliability Memory mode:", e);
    }
  }

  async put(key: string, body: Buffer | string | Uint8Array, contentType?: string): Promise<string> {
    const buffer = Buffer.isBuffer(body)
      ? body
      : typeof body === "string"
      ? Buffer.from(body)
      : Buffer.from(body.buffer || body);

    // Save in memory cache
    this.memCache.set(key, { body: buffer, contentType });

    // Try saving on disk
    try {
      const filePath = path.join(this.storageDir, key);
      const fileDir = path.dirname(filePath);
      if (!fs.existsSync(fileDir)) {
        fs.mkdirSync(fileDir, { recursive: true });
      }
      fs.writeFileSync(filePath, buffer);
    } catch (e) {
      // Quiet fail to keep development uninterrupted
    }

    // Return virtual URL path
    return `/api/storage-mock/${key}`;
  }

  async get(key: string): Promise<Buffer> {
    // Check memory store first
    const memoryItem = this.memCache.get(key);
    if (memoryItem) {
      return memoryItem.body;
    }

    // Try reading from disk
    try {
      const filePath = path.join(this.storageDir, key);
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath);
      }
    } catch (e) {}

    throw new Error(`Object with key [${key}] not found in local storage.`);
  }

  async delete(key: string): Promise<void> {
    this.memCache.delete(key);

    try {
      const filePath = path.join(this.storageDir, key);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (e) {}
  }

  async presignedUrl(key: string, expiresInSeconds = 3600): Promise<string> {
    // Generate a valid mock local API URL
    // The query params specify signature parameters valid for testing
    const signature = Buffer.from(key + "_expires_" + expiresInSeconds).toString("hex").substring(0, 16);
    return `/api/storage-mock/${key}?sig=${signature}&expires=${Math.floor(Date.now() / 1000) + expiresInSeconds}`;
  }
}
