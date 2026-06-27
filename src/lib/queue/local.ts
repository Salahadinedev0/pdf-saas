import { QueueDriver, QueueJob } from "./adapter.js";

export class LocalQueueDriver implements QueueDriver {
  private jobs = new Map<string, QueueJob>();
  
  // Handlers registered dynamically or standard fallback
  private jobHandler?: (payload: any) => Promise<any>;

  setHandler(handler: (payload: any) => Promise<any>) {
    this.jobHandler = handler;
  }

  constructor(customHandler?: (payload: any) => Promise<any>) {
    this.jobHandler = customHandler;
  }

  async enqueue(queueName: string, payload: any, delaySeconds = 0): Promise<string> {
    const jobId = `job_${Math.random().toString(36).substring(2, 11)}`;
    
    const job: QueueJob = {
      id: jobId,
      queueName,
      payload,
      delaySeconds,
      status: "pending",
      createdAt: new Date().toISOString()
    };

    this.jobs.set(jobId, job);

    // Simulate async delayed processing on local machine
    const delayMs = delaySeconds * 1000 || 50; 
    setTimeout(async () => {
      const activeJob = this.jobs.get(jobId);
      if (!activeJob) return;

      activeJob.status = "processing";
      console.log(`⏳ [QUEUE SIMULATOR] Processing background job [${jobId}] for queue: ${queueName}`);

      try {
        if (this.jobHandler) {
          await this.jobHandler(payload);
        } else {
          // General simulated time-consuming PDF parsing / OCR job
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
        activeJob.status = "completed";
        console.log(`✅ [QUEUE SIMULATOR] Finished background job [${jobId}] successfully`);
      } catch (e) {
        activeJob.status = "failed";
        console.error(`❌ [QUEUE SIMULATOR] Background job [${jobId}] execution crashed:`, e);
      }
    }, delayMs);

    return jobId;
  }

  async getJobStatus(jobId: string): Promise<QueueJob | null> {
    return this.jobs.get(jobId) || null;
  }
}
