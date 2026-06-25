import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:3000";

test.describe("Security Pipeline & Background Worker E2E Tests", () => {

  test("1. Complete end-to-end PDF upload -> conversion -> status validation", async ({ request }) => {
    // A simplified valid PDF header
    const pdfBuffer = Buffer.concat([
      Buffer.from("%PDF-1.5\n"),
      Buffer.alloc(100)
    ]);

    // 1. Upload the PDF file
    const uploadRes = await request.post(`${BASE_URL}/api/upload`, {
      multipart: {
        file: {
          name: "business_plan.pdf",
          mimeType: "application/pdf",
          buffer: pdfBuffer
        }
      }
    });

    expect(uploadRes.status()).toBe(200);
    const uploadData = await uploadRes.json();
    const { jobId, storageKey } = uploadData;
    expect(jobId).toBeDefined();
    expect(storageKey).toBeDefined();

    // 2. Trigger the conversion process
    const convertRes = await request.post(`${BASE_URL}/api/convert`, {
      data: {
        jobId,
        sourceKey: storageKey,
        targetFormat: "docx"
      }
    });

    expect(convertRes.status()).toBe(200);
    const convertData = await convertRes.json();
    expect(convertData.success).toBe(true);

    // 3. Poll the job status endpoint until completed
    let status = "pending";
    let downloadUrl = "";
    let attempts = 0;
    const maxAttempts = 12; // 12 seconds max

    while (status !== "completed" && status !== "failed" && attempts < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const statusRes = await request.get(`${BASE_URL}/api/jobs/${jobId}`);
      expect(statusRes.status()).toBe(200);
      const statusData = await statusRes.json();
      status = statusData.status;
      downloadUrl = statusData.downloadUrl;
      attempts++;
    }

    expect(status).toBe("completed");
    expect(downloadUrl).toBeDefined();
    expect(downloadUrl.length).toBeGreaterThan(0);

    // 4. Download file verification
    const downloadRes = await request.get(`${BASE_URL}${downloadUrl}`);
    expect(downloadRes.status()).toBe(200);
    const docxContent = await downloadRes.body();
    expect(docxContent.length).toBeGreaterThan(0);
  });

  test("2. Conversion fails cleanly with 404 for invalid/non-existent jobId", async ({ request }) => {
    const invalidJobId = "job_never_seen_before_uuid_" + Math.random().toString(36).substring(7);
    const convertRes = await request.post(`${BASE_URL}/api/convert`, {
      data: {
        jobId: invalidJobId,
        sourceKey: "uploads/missing.pdf",
        targetFormat: "docx"
      }
    });

    expect(convertRes.status()).toBe(404);
    const convertData = await convertRes.json();
    expect(convertData.error).toContain("Job entity not found");
  });

  test("3. Triggering conversion with corrupt/missing source key flags job as failed", async ({ request }) => {
    // 1. Create a stub pending job in DB by uploading a valid file first
    const pdfBuffer = Buffer.concat([
      Buffer.from("%PDF-1.5\n"),
      Buffer.alloc(50)
    ]);

    const uploadRes = await request.post(`${BASE_URL}/api/upload`, {
      multipart: {
        file: {
          name: "source_failure_test.pdf",
          mimeType: "application/pdf",
          buffer: pdfBuffer
        }
      }
    });

    expect(uploadRes.status()).toBe(200);
    const { jobId } = await uploadRes.json();

    // 2. Trigger conversion with an invalid source key (causes download error in worker)
    const convertRes = await request.post(`${BASE_URL}/api/convert`, {
      data: {
        jobId,
        sourceKey: "this/file/does/not/exist.pdf",
        targetFormat: "docx"
      }
    });

    expect(convertRes.status()).toBe(200);

    // 3. Poll and ensure status is flagged as failed
    let status = "pending";
    let attempts = 0;
    while (status !== "failed" && attempts < 10) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const statusRes = await request.get(`${BASE_URL}/api/jobs/${jobId}`);
      const statusData = await statusRes.json();
      status = statusData.status;
      attempts++;
    }

    expect(status).toBe("failed");
  });

});
