import { QueueDriver, QueueJob } from "./adapter.js";
import { LocalQueueDriver } from "./local.js";
import { QStashQueueDriver } from "./qstash.js";
import { envConfig } from "../config.js";

function createQueueDriver(): QueueDriver {
  if (envConfig.QUEUE_DRIVER === "qstash") {
    console.log("🚀 Initializing Upstash QStash Queue Driver...");
    return new QStashQueueDriver({
      token: envConfig.QSTASH_TOKEN || "",
      appUrl: process.env.APP_URL || "http://localhost:3000",
    });
  }

  console.log("📦 Initializing LOCAL Simulated Memory Queue Driver...");
  return new LocalQueueDriver();
}

export const queue = createQueueDriver();
export type { QueueDriver, QueueJob };
export { LocalQueueDriver, QStashQueueDriver };
