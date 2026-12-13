import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { JobsRepository } from "../../db/jobs-repo";
import * as schema from "../../db/schema";

// Custom assert helper
function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${message}`);
    process.exit(1);
  }
}

async function runDbTests() {
  console.log("==================================================");
  console.log("🧪 STARTING TURSO / SQL DEPOS REPO CRUD TEST...   ");
  console.log("==================================================");

  // 1. Initialize In-Memory Client & Drizzle instance to isolate test state
  console.log("👉 Step 1: Initializing fast in-memory SQLite wrapper...");
  const memoryClient = createClient({ url: "file::memory:" });
  const testDb = drizzle(memoryClient, { schema });

  // 2. Execute DDL to setup schema layout in memory
  console.log("👉 Step 2: Creating schema layouts (JOBS, CONVERSIONS, RATE_LIMITS)...");
  try {
    await testDb.run(`
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'pending',
        source_format TEXT NOT NULL,
        target_format TEXT NOT NULL,
        source_url TEXT NOT NULL,
        output_url TEXT,
        size_bytes INTEGER NOT NULL,
        ip_address TEXT,
        user_agent TEXT,
        created_at TEXT NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        expires_at TEXT,
        error TEXT,
        source_hash TEXT,
        quarantined INTEGER NOT NULL DEFAULT 0,
        version_pointer TEXT NOT NULL DEFAULT 'latest',
        ocr_langs TEXT
      );
    `);

    await testDb.run(`
      CREATE TABLE IF NOT EXISTS conversions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        duration_ms INTEGER NOT NULL,
        ocr_used INTEGER NOT NULL DEFAULT 0,
        ocr_langs TEXT,
        conversion_quality_score INTEGER
      );
    `);

    await testDb.run(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip_address TEXT NOT NULL,
        action_type TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 1,
        window_start INTEGER NOT NULL
      );
    `);
    
    // Create corresponding indexes as defined in the schema
    await testDb.run(`CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);`);
    await testDb.run(`CREATE INDEX IF NOT EXISTS idx_jobs_expires_at ON jobs(expires_at);`);
    await testDb.run(`CREATE INDEX IF NOT EXISTS idx_jobs_ip_created ON jobs(ip_address, created_at);`);
    await testDb.run(`CREATE INDEX IF NOT EXISTS idx_jobs_source_hash ON jobs(source_hash);`);
    await testDb.run(`CREATE INDEX IF NOT EXISTS idx_rate_limits_ip_action_window ON rate_limits(ip_address, action_type, window_start);`);

    console.log("   ✅ Database schema bootstrapped successfully!");
  } catch (err: any) {
    console.error("❌ Schema bootstrap failed:", err);
    process.exit(1);
  }

  // 3. Instantiate repository with injected test database client
  console.log("👉 Step 3: Injecting isolated testDb client into JobsRepository...");
  const repo = new JobsRepository(testDb);

  const testJobId = "job_test_uuid_abc_123";
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60); // +1 hour

  // 4. CRUD: CREATE test
  console.log("👉 Step 4: Testing CREATE operation...");
  try {
    const jobData: typeof schema.jobs.$inferInsert = {
      id: testJobId,
      status: "pending",
      sourceFormat: "pdf",
      targetFormat: "docx",
      sourceUrl: "uploads/sample_upload_file.pdf",
      sizeBytes: 154200,
      ipAddress: "127.0.0.1",
      userAgent: "MochaTestRunner/1.0",
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    };

    const createdJob = await repo.createJob(jobData);
    assert(createdJob !== null, "Created job should return non-null object");
    assert(createdJob?.id === testJobId, "Created job ID should match test target");
    assert(createdJob?.status === "pending", "Initial job status should be pending");
    assert(createdJob?.sizeBytes === 154200, "Size in bytes property should match inputs");
    console.log("   ✅ Create operation assertions passed!");
  } catch (err: any) {
    console.error("❌ CREATE test block failed:", err);
    process.exit(1);
  }

  // 5. CRUD: READ test
  console.log("👉 Step 5: Testing READ operation...");
  try {
    const fetched = await repo.getJob(testJobId);
    assert(fetched !== null, "Fetched job should not be null");
    assert(fetched?.sourceFormat === "pdf", "Source format must equal pdf");
    assert(fetched?.ipAddress === "127.0.0.1", "IP address metadata should be correct");
    console.log("   ✅ Read operation assertions passed!");
  } catch (err: any) {
    console.error("❌ READ test block failed:", err);
    process.exit(1);
  }

  // 6. CRUD: UPDATE test
  console.log("👉 Step 6: Testing UPDATE operation...");
  try {
    const startedTime = new Date().toISOString();
    const updated = await repo.updateJobStatus(testJobId, "processing", {
      startedAt: startedTime,
    });

    assert(updated !== null, "Updated job output should not be null");
    assert(updated?.status === "processing", "Updated state should be processing");
    assert(updated?.startedAt === startedTime, "Started timestamp should match set value");

    // Double check state persist
    const refetched = await repo.getJob(testJobId);
    assert(refetched?.status === "processing", "Persisted field must remain processing");
    console.log("   ✅ Update operation assertions passed!");
  } catch (err: any) {
    console.error("❌ UPDATE test block failed:", err);
    process.exit(1);
  }

  // 7. EXPIRATION QUERY list test
  console.log("👉 Step 7: Testing listExpiredJobs lookup query...");
  try {
    // Current time is before expiresAt, list should be empty
    const beforeExpiry = await repo.listExpiredJobs(now.toISOString());
    assert(beforeExpiry.length === 0, "Lookup before expires time should return zero items");

    // Fetch expiration on later timeline
    const testPastTime = new Date(expires.getTime() + 1000 * 60).toISOString(); // 1 min past expiry
    const pastExpiry = await repo.listExpiredJobs(testPastTime);
    assert(pastExpiry.length === 1, "Our test job should be flagged as expired past its expiry date");
    assert(pastExpiry[0].id === testJobId, "The returned expired job must be our test job");
    console.log("   ✅ Expiration list queries assertions passed!");
  } catch (err: any) {
    console.error("❌ EXPIRATION test block failed:", err);
    process.exit(1);
  }

  // 8. FOREIGN KEY Cascades Check
  console.log("👉 Step 8: Testing table relationships and CASCADE trigger...");
  try {
    // Insert a conversion details reference rows
    const cData = {
      jobId: testJobId,
      durationMs: 4500,
      ocrUsed: true,
      ocrLangs: "fra,eng",
      conversionQualityScore: 5,
    };

    // Use direct SQL or Drizzle insert
    await testDb.insert(schema.conversions).values(cData);

    // Verify insert worked
    const conversionResult = await testDb.select().from(schema.conversions).limit(1);
    assert(conversionResult.length === 1, "Conversion info item should be written to memory");
    assert(conversionResult[0].jobId === testJobId, "Foreign key should point to target job");

    // 9. CRUD: DELETE test & verify cascading
    console.log("👉 Step 9: Testing DELETE operation and database integrity...");
    const deleted = await repo.deleteJob(testJobId);
    assert(deleted !== null, "Returned deleted record should exist");
    assert(deleted?.id === testJobId, "ID of deleted item must match requested key");

    // Ensure job no longer exists
    const finalGetJob = await repo.getJob(testJobId);
    assert(finalGetJob === null, "Deleted job item must return null on fetching");

    // Ensure CASCAED deleted conversion record
    const finalConversions = await testDb.select().from(schema.conversions);
    assert(finalConversions.length === 0, "Sub-conversion row should have been cascaded automatically on Job deletion");

    console.log("   ✅ Delete & CASCADE validation check passed correctly!");
  } catch (err: any) {
    console.error("❌ CASCADE integrity test failure:", err);
    process.exit(1);
  }

  console.log("\n==================================================");
  console.log("🎉 ALL TURSO DATABASE REPO CRUD TESTS PASSED!      ");
  console.log("==================================================");
  process.exit(0);
}

runDbTests();
