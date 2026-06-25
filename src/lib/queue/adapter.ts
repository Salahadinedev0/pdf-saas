export interface QueueJob {
  id: string;
  queueName: string;
  payload: any;
  delaySeconds?: number;
  status: "pending" | "processing" | "completed" | "failed";
  createdAt: string;
}

export interface QueueDriver {
  /**
   * Pushes a new background task/job onto the queue. Returns the job ID.
   */
  enqueue(queueName: string, payload: any, delaySeconds?: number): Promise<string>;

  /**
   * Queries details of a completed or executing job.
   */
  getJobStatus(jobId: string): Promise<QueueJob | null>;
}
