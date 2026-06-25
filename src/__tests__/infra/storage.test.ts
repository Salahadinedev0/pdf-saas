import { storage } from "../../lib/storage";
import { cache } from "../../lib/cache";
import { queue } from "../../lib/queue";

// Simple custom test runner assert helper
function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${message}`);
    process.exit(1);
  }
}

async function runTests() {
  console.log("==================================================");
  console.log("🧪 STARTING CLOUD INFRASTRUCTURE SMOKE TESTS...   ");
  console.log("==================================================");

  // 1. STORAGE TESTS
  console.log("\n📁 [1/3] Testing Storage Driver Adapter:");
  try {
    const testKey = "smoke-test/file.txt";
    const testContent = "Infrastructure Validation Token: " + Date.now();

    console.log("   -> Putting test object...");
    const putResult = await storage.put(testKey, testContent, "text/plain");
    console.log("      [Result]:", putResult);
    assert(!!putResult, "Put action must return a path/value");

    console.log("   -> Getting test object...");
    const retrieved = await storage.get(testKey);
    const retrievedStr = retrieved.toString();
    console.log("      [Retrieved]:", retrievedStr);
    assert(retrievedStr === testContent, "Retrieved content must match original content");

    console.log("   -> Generating signed access URL...");
    const signedUrl = await storage.presignedUrl(testKey, 600);
    console.log("      [Signed URL]:", signedUrl);
    assert(typeof signedUrl === "string" && signedUrl.length > 0, "Signed URL should be a valid string");

    console.log("   -> Deleting test object...");
    await storage.delete(testKey);

    let deleteVerified = false;
    try {
      await storage.get(testKey);
    } catch (e) {
      deleteVerified = true;
    }
    assert(deleteVerified, "Fetching deleted object should throw an error");
    console.log("   ✅ Storage Driver passed assertions successfully!");
  } catch (error) {
    console.error("❌ Storage test block failed:", error);
    process.exit(1);
  }

  // 2. CACHE TESTS
  console.log("\n⚡ [2/3] Testing Cache Driver Adapter:");
  try {
    const cacheKey = "smoke:cached_string";
    const cacheValue = { userId: 42, role: "admin", verified: true };

    console.log("   -> Setting cache value...");
    await cache.set(cacheKey, cacheValue, 5); // 5 seconds TTL

    console.log("   -> Retrieving cache value...");
    const cachedItem = await cache.get<typeof cacheValue>(cacheKey);
    console.log("      [Cached Value]:", JSON.stringify(cachedItem));
    assert(cachedItem !== null, "Cached value should not be null");
    assert(cachedItem?.userId === 42, "Cached property 'userId' should equal 42");

    console.log("   -> Deleting cache value...");
    await cache.delete(cacheKey);
    const afterDelete = await cache.get(cacheKey);
    assert(afterDelete === null, "Deleted cache key should return null");

    console.log("   ✅ Cache Driver passed assertions successfully!");
  } catch (error) {
    console.error("❌ Cache test block failed:", error);
    process.exit(1);
  }

  // 3. QUEUE TESTS
  console.log("\n⏳ [3/3] Testing Queue Driver Adapter:");
  try {
    const queueName = "pdf-transform-queue";
    const payload = { fileId: "123-abc", format: "docx", extractOcr: true };

    console.log("   -> Enqueuing continuous background work job...");
    const jobId = await queue.enqueue(queueName, payload, 1); // 1s second delay
    console.log("      [Job ID]:", jobId);
    assert(!!jobId, "Enqueue job should return a non-empty string Job ID");

    console.log("   -> Getting job status layout (initial state)...");
    const job = await queue.getJobStatus(jobId);
    console.log("      [Initial Status]:", job?.status);
    assert(job !== null, "Job status check should find the enqueued job");
    assert(job?.status === "pending" || job?.status === "processing", "Initial job state should be pending/processing");

    console.log("   -> Waiting 2.5s for simulated local worker execution...");
    await new Promise((resolve) => setTimeout(resolve, 2500));

    const finalJob = await queue.getJobStatus(jobId);
    console.log("      [Final Status]:", finalJob?.status);
    assert(finalJob !== null, "Job object should still exist");
    
    // In local mode, job finishes and changes state autonomously
    assert(finalJob?.status === "completed", "Job status should resolve to completed");
    console.log("   ✅ Queue Driver passed assertions successfully!");
  } catch (error) {
    console.error("❌ Queue test block failed:", error);
    process.exit(1);
  }

  console.log("\n==================================================");
  console.log("🎉 ALL INFRAS SMOKE TESTS PASSED GLORIOUSLY!      ");
  console.log("==================================================");
  process.exit(0);
}

runTests();
