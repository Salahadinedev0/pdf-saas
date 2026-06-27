import { QueueDriver, QueueJob } from "./adapter.js";
import { Client } from "@upstash/qstash";
import { cache } from "../cache/index.js";

export class QStashQueueDriver implements QueueDriver {
  private client: Client;
  private appUrl: string;

  constructor(config: { token: string; appUrl: string }) {
    this.client = new Client({ token: config.token });
    this.appUrl = config.appUrl || "http://localhost:3000";
  }

  async enqueue(queueName: string, payload: any, delaySeconds = 0): Promise<string> {
    const jobId = `job_qstash_${Math.random().toString(36).substring(2, 11)}`;

    const job: QueueJob = {
      id: jobId,
      queueName,
      payload,
      delaySeconds,
      status: "pending",
      createdAt: new Date().toISOString()
    };

    // Store in our unified cache engine for status tracking
    await cache.set(`job:${jobId}`, job, 86400); // 1-day TTL for job telemetry

    try {
      // QStash calls our webhook endpoint
      const destinationUrl = `${this.appUrl.endsWith("/") ? this.appUrl : `${this.appUrl}/`}api/queue-webhook`;

      await this.client.publishJSON({
        url: destinationUrl,
        body: {
          jobId,
          queueName,
          payload,
        },
        delay: delaySeconds, // delay in seconds
      });
    } catch (e) {
      console.error(`⚠️ QStash invocation error:`, e);
      // Even if cloud trigger fails, key is logged in cache as failed
      job.status = "failed";
      await cache.set(`job:${jobId}`, job, 86400);
    }

    return jobId;
  }

  async getJobStatus(jobId: string): Promise<QueueJob | null> {
    // Read from the active cache
    return await cache.get<QueueJob>(`job:${jobId}`);
  }
}
