# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: src/__tests__/e2e/conversion.spec.ts >> Security Pipeline & Background Worker E2E Tests >> 1. Complete end-to-end PDF upload -> conversion -> status validation
- Location: src/__tests__/e2e/conversion.spec.ts:7:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "completed"
Received: "failed"
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | const BASE_URL = "http://localhost:3000";
  4   | 
  5   | test.describe("Security Pipeline & Background Worker E2E Tests", () => {
  6   | 
  7   |   test("1. Complete end-to-end PDF upload -> conversion -> status validation", async ({ request }) => {
  8   |     // A simplified valid PDF header
  9   |     const pdfBuffer = Buffer.concat([
  10  |       Buffer.from("%PDF-1.5\n"),
  11  |       Buffer.alloc(100)
  12  |     ]);
  13  | 
  14  |     // 1. Upload the PDF file
  15  |     const uploadRes = await request.post(`${BASE_URL}/api/upload`, {
  16  |       multipart: {
  17  |         file: {
  18  |           name: "business_plan.pdf",
  19  |           mimeType: "application/pdf",
  20  |           buffer: pdfBuffer
  21  |         }
  22  |       }
  23  |     });
  24  | 
  25  |     expect(uploadRes.status()).toBe(200);
  26  |     const uploadData = await uploadRes.json();
  27  |     const { jobId, storageKey } = uploadData;
  28  |     expect(jobId).toBeDefined();
  29  |     expect(storageKey).toBeDefined();
  30  | 
  31  |     // 2. Trigger the conversion process
  32  |     const convertRes = await request.post(`${BASE_URL}/api/convert`, {
  33  |       data: {
  34  |         jobId,
  35  |         sourceKey: storageKey,
  36  |         targetFormat: "docx"
  37  |       }
  38  |     });
  39  | 
  40  |     expect(convertRes.status()).toBe(200);
  41  |     const convertData = await convertRes.json();
  42  |     expect(convertData.success).toBe(true);
  43  | 
  44  |     // 3. Poll the job status endpoint until completed
  45  |     let status = "pending";
  46  |     let downloadUrl = "";
  47  |     let attempts = 0;
  48  |     const maxAttempts = 12; // 12 seconds max
  49  | 
  50  |     while (status !== "completed" && status !== "failed" && attempts < maxAttempts) {
  51  |       await new Promise((resolve) => setTimeout(resolve, 1000));
  52  |       const statusRes = await request.get(`${BASE_URL}/api/jobs/${jobId}`);
  53  |       expect(statusRes.status()).toBe(200);
  54  |       const statusData = await statusRes.json();
  55  |       status = statusData.status;
  56  |       downloadUrl = statusData.downloadUrl;
  57  |       attempts++;
  58  |     }
  59  | 
> 60  |     expect(status).toBe("completed");
      |                    ^ Error: expect(received).toBe(expected) // Object.is equality
  61  |     expect(downloadUrl).toBeDefined();
  62  |     expect(downloadUrl.length).toBeGreaterThan(0);
  63  | 
  64  |     // 4. Download file verification
  65  |     const downloadRes = await request.get(`${BASE_URL}${downloadUrl}`);
  66  |     expect(downloadRes.status()).toBe(200);
  67  |     const docxContent = await downloadRes.body();
  68  |     expect(docxContent.length).toBeGreaterThan(0);
  69  |   });
  70  | 
  71  |   test("2. Conversion fails cleanly with 404 for invalid/non-existent jobId", async ({ request }) => {
  72  |     const invalidJobId = "job_never_seen_before_uuid_" + Math.random().toString(36).substring(7);
  73  |     const convertRes = await request.post(`${BASE_URL}/api/convert`, {
  74  |       data: {
  75  |         jobId: invalidJobId,
  76  |         sourceKey: "uploads/missing.pdf",
  77  |         targetFormat: "docx"
  78  |       }
  79  |     });
  80  | 
  81  |     expect(convertRes.status()).toBe(404);
  82  |     const convertData = await convertRes.json();
  83  |     expect(convertData.error).toContain("Job entity not found");
  84  |   });
  85  | 
  86  |   test("3. Triggering conversion with corrupt/missing source key flags job as failed", async ({ request }) => {
  87  |     // 1. Create a stub pending job in DB by uploading a valid file first
  88  |     const pdfBuffer = Buffer.concat([
  89  |       Buffer.from("%PDF-1.5\n"),
  90  |       Buffer.alloc(50)
  91  |     ]);
  92  | 
  93  |     const uploadRes = await request.post(`${BASE_URL}/api/upload`, {
  94  |       multipart: {
  95  |         file: {
  96  |           name: "source_failure_test.pdf",
  97  |           mimeType: "application/pdf",
  98  |           buffer: pdfBuffer
  99  |         }
  100 |       }
  101 |     });
  102 | 
  103 |     expect(uploadRes.status()).toBe(200);
  104 |     const { jobId } = await uploadRes.json();
  105 | 
  106 |     // 2. Trigger conversion with an invalid source key (causes download error in worker)
  107 |     const convertRes = await request.post(`${BASE_URL}/api/convert`, {
  108 |       data: {
  109 |         jobId,
  110 |         sourceKey: "this/file/does/not/exist.pdf",
  111 |         targetFormat: "docx"
  112 |       }
  113 |     });
  114 | 
  115 |     expect(convertRes.status()).toBe(200);
  116 | 
  117 |     // 3. Poll and ensure status is flagged as failed
  118 |     let status = "pending";
  119 |     let attempts = 0;
  120 |     while (status !== "failed" && attempts < 10) {
  121 |       await new Promise((resolve) => setTimeout(resolve, 1000));
  122 |       const statusRes = await request.get(`${BASE_URL}/api/jobs/${jobId}`);
  123 |       const statusData = await statusRes.json();
  124 |       status = statusData.status;
  125 |       attempts++;
  126 |     }
  127 | 
  128 |     expect(status).toBe("failed");
  129 |   });
  130 | 
  131 | });
  132 | 
```