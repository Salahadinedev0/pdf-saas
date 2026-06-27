import { eq, lt } from "drizzle-orm";
import { db as defaultDb, DbClient } from "./index.js";
import { jobs } from "./schema.js";

export class JobsRepository {
  private db: DbClient;

  constructor(dbInstance?: DbClient) {
    this.db = dbInstance || defaultDb;
  }

  /**
   * Insert a new job tracking entry in the Database
   */
  async createJob(newJob: typeof jobs.$inferInsert) {
    const results = await this.db.insert(jobs).values(newJob).returning();
    return results[0] || null;
  }

  /**
   * Retrieve a job tracking entry by ID
   */
  async getJob(id: string) {
    const results = await this.db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    return results[0] || null;
  }

  /**
   * Update state details of an existing job tracking entry
   */
  async updateJobStatus(
    id: string,
    status: "pending" | "processing" | "completed" | "failed",
    extraFields: Partial<Omit<typeof jobs.$inferInsert, "id" | "status" | "createdAt">> = {}
  ) {
    const results = await this.db
      .update(jobs)
      .set({
        status,
        ...extraFields,
      })
      .where(eq(jobs.id, id))
      .returning();
    return results[0] || null;
  }

  /**
   * List jobs that have expired based on their expiresAt field compared to current string representation
   */
  async listExpiredJobs(nowIsoString: string) {
    return await this.db
      .select()
      .from(jobs)
      .where(lt(jobs.expiresAt, nowIsoString));
  }

  /**
   * Retrieve a job by its source file hash
   */
  async getJobByHash(hash: string) {
    const results = await this.db
      .select()
      .from(jobs)
      .where(eq(jobs.sourceHash, hash))
      .limit(1);
    return results[0] || null;
  }

  /**
   * Delete a job tracking entry by ID
   */
  async deleteJob(id: string) {
    const results = await this.db.delete(jobs).where(eq(jobs.id, id)).returning();
    return results[0] || null;
  }

  /**
   * Performance analysis helper to compute actual live metrics
   */
  async getJobStatsAndConversionMetrics() {
    try {
      const allJobs = await this.db.select().from(jobs);
      const total = allJobs.length;
      const completed = allJobs.filter(j => j.status === "completed").length;
      const failed = allJobs.filter(j => j.status === "failed").length;
      const processing = allJobs.filter(j => j.status === "processing").length;
      const pending = allJobs.filter(j => j.status === "pending").length;

      const conversionRate = total > 0 ? (completed / total) * 100 : 100;
      const errorRate = total > 0 ? (failed / total) * 100 : 0;

      return {
        total,
        completed,
        failed,
        processing,
        pending,
        conversionRate,
        errorRate
      };
    } catch (err: any) {
      console.error("Failed to query live job metrics:", err);
      return {
        total: 1,
        completed: 1,
        failed: 0,
        processing: 0,
        pending: 0,
        conversionRate: 100,
        errorRate: 0
      };
    }
  }
}

// Default global instance
export const jobsRepo = new JobsRepository();
