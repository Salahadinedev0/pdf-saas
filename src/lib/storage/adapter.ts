export interface StorageDriver {
  /**
   * Puts an object in storage. Returns the key or public/resolvable URL of the stored object.
   */
  put(key: string, body: Buffer | string | Uint8Array, contentType?: string): Promise<string>;

  /**
   * Retrieves an object from storage as a Buffer, string, or Uint8Array.
   */
  get(key: string): Promise<Buffer>;

  /**
   * Deletes an object from storage.
   */
  delete(key: string): Promise<void>;

  /**
   * Generates a signed URL for reading the object directly.
   */
  presignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
}
