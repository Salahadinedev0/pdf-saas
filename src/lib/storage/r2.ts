import { StorageDriver } from "./adapter.js";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export class R2StorageDriver implements StorageDriver {
  private client: S3Client;
  private bucketName: string;
  private publicUrl: string;

  constructor(config: {
    accountId: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucketName: string;
    publicUrl?: string;
  }) {
    this.bucketName = config.bucketName;
    this.publicUrl = config.publicUrl || "";

    // Cloudflare R2 S3 endpoint layout
    this.client = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async put(key: string, body: Buffer | string | Uint8Array, contentType?: string): Promise<string> {
    const buffer = Buffer.isBuffer(body)
      ? body
      : typeof body === "string"
      ? Buffer.from(body)
      : Buffer.from(body.buffer || body);

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType || "application/octet-stream",
      })
    );

    // If we have a public URL configured, return the full asset URL. Otherwise return the storage key
    if (this.publicUrl) {
      const sanitizedBase = this.publicUrl.endsWith("/") ? this.publicUrl : `${this.publicUrl}/`;
      return `${sanitizedBase}${key}`;
    }

    return key;
  }

  async get(key: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })
    );

    if (!response.Body) {
      throw new Error(`Empty body returned from Cloudflare R2 for key: ${key}`);
    }

    // Convert readable stream to a single Buffer
    const array = await response.Body.transformToByteArray();
    return Buffer.from(array);
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })
    );
  }

  async presignedUrl(key: string, expiresInSeconds = 3600): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }
}
