import { StorageDriver } from "./adapter.js";
import { LocalStorageDriver } from "./local.js";
import { R2StorageDriver } from "./r2.js";
import { envConfig } from "../config.js";

function createStorageDriver(): StorageDriver {
  if (envConfig.STORAGE_DRIVER === "r2") {
    console.log("🚀 Initializing Cloudflare R2 Storage driver for Bucket:", envConfig.R2_BUCKET_NAME);
    return new R2StorageDriver({
      accountId: envConfig.R2_ACCOUNT_ID || "",
      accessKeyId: envConfig.R2_ACCESS_KEY_ID || "",
      secretAccessKey: envConfig.R2_SECRET_ACCESS_KEY || "",
      bucketName: envConfig.R2_BUCKET_NAME || "",
      publicUrl: envConfig.R2_PUBLIC_URL,
    });
  }

  console.log("📦 Initializing LOCAL fallback Storage Driver in directory:", envConfig.LOCAL_STORAGE_DIR);
  return new LocalStorageDriver(envConfig.LOCAL_STORAGE_DIR);
}

// Singleton storage instance for application-wide imports
export const storage = createStorageDriver();
export type { StorageDriver };
export { LocalStorageDriver, R2StorageDriver };
