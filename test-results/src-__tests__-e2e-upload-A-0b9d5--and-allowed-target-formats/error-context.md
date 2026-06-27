# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: src/__tests__/e2e/upload.spec.ts >> API E2E Tests: File Upload & Conversions validation pipeline >> 1. Upload valid PDF file -> should return 200 with jobId and allowed target formats
- Location: src/__tests__/e2e/upload.spec.ts:7:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 500
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | const BASE_URL = "http://localhost:3000";
  4   | 
  5   | test.describe("API E2E Tests: File Upload & Conversions validation pipeline", () => {
  6   |   
  7   |   test("1. Upload valid PDF file -> should return 200 with jobId and allowed target formats", async ({ request }) => {
  8   |     // PDF Magic bytes header: %PDF
  9   |     const pdfBuffer = Buffer.concat([
  10  |       Buffer.from("%PDF-1.5\n"),
  11  |       Buffer.alloc(100) // general dummy content filler
  12  |     ]);
  13  | 
  14  |     const res = await request.post(`${BASE_URL}/api/upload`, {
  15  |       multipart: {
  16  |         file: {
  17  |           name: "resume.pdf",
  18  |           mimeType: "application/pdf",
  19  |           buffer: pdfBuffer
  20  |         }
  21  |       }
  22  |     });
  23  | 
> 24  |     expect(res.status()).toBe(200);
      |                          ^ Error: expect(received).toBe(expected) // Object.is equality
  25  |     const body = await res.json();
  26  |     
  27  |     expect(body).toHaveProperty("jobId");
  28  |     expect(body).toHaveProperty("expiresAt");
  29  |     expect(body).toHaveProperty("sourceFormat", "pdf");
  30  |     expect(body.allowedTargets).toContain("docx");
  31  |   });
  32  | 
  33  |   test("2. Upload invalid executable format (.exe) -> should block and return 415", async ({ request }) => {
  34  |     // EXE Magic bytes header: MZ
  35  |     const exeBuffer = Buffer.from("MZ900000abcde_custom_exe_bytes...");
  36  | 
  37  |     const res = await request.post(`${BASE_URL}/api/upload`, {
  38  |       multipart: {
  39  |         file: {
  40  |           name: "installer.exe",
  41  |           mimeType: "application/x-msdownload",
  42  |           buffer: exeBuffer
  43  |         }
  44  |       }
  45  |     });
  46  | 
  47  |     expect(res.status()).toBe(415);
  48  |     const body = await res.json();
  49  |     expect(body.error).toContain("magic bytes");
  50  |   });
  51  | 
  52  |   test("3. Upload oversized payload file exceeding 50MB -> should return 413", async ({ request }) => {
  53  |     // Create an artificial oversized buffer (51 Megabytes)
  54  |     const largeBuffer = Buffer.concat([
  55  |       Buffer.from("%PDF-1.5\n"),
  56  |       Buffer.alloc(51 * 1024 * 1024)
  57  |     ]);
  58  | 
  59  |     const res = await request.post(`${BASE_URL}/api/upload`, {
  60  |       multipart: {
  61  |         file: {
  62  |           name: "huge_file.pdf",
  63  |           mimeType: "application/pdf",
  64  |           buffer: largeBuffer
  65  |         }
  66  |       }
  67  |     });
  68  | 
  69  |     expect(res.status()).toBe(413);
  70  |     const body = await res.json();
  71  |     expect(body.code).toBe("FILE_TOO_LARGE");
  72  |   });
  73  | 
  74  |   test("4. Upload 6 times rapidly -> 6th request should yield 429 too many requests", async ({ request }) => {
  75  |     const pdfBuffer = Buffer.concat([
  76  |       Buffer.from("%PDF-1.5\n"),
  77  |       Buffer.alloc(50)
  78  |     ]);
  79  | 
  80  |     const ipOverrideIndex = Math.floor(Math.random() * 10000);
  81  |     const mockIp = `192.168.10.${ipOverrideIndex}`;
  82  | 
  83  |     // Fire 6 consecutive upload attempts carrying identical trace/simulation headers to hit sliding limits (Limit 5/h)
  84  |     const responses = [];
  85  |     for (let i = 0; i < 6; i++) {
  86  |       const res = await request.post(`${BASE_URL}/api/upload`, {
  87  |         headers: {
  88  |           "x-forwarded-for": mockIp
  89  |         },
  90  |         multipart: {
  91  |           file: {
  92  |             name: `sequential_doc_${i}.pdf`,
  93  |             mimeType: "application/pdf",
  94  |             buffer: pdfBuffer
  95  |           }
  96  |         }
  97  |       });
  98  |       responses.push(res);
  99  |     }
  100 | 
  101 |     // First 5 attempts should successfully pass validation and limits
  102 |     for (let i = 0; i < 5; i++) {
  103 |       expect(responses[i].status()).toBe(200);
  104 |     }
  105 | 
  106 |     // The 6th immediate back-to-back attempt from the same client IP must return HTTP status 429 with retry period headers
  107 |     const lastRes = responses[5];
  108 |     expect(lastRes.status()).toBe(429);
  109 |     
  110 |     const headers = lastRes.headers();
  111 |     expect(headers).toHaveProperty("retry-after");
  112 |     
  113 |     const body = await lastRes.json();
  114 |     expect(body.code).toBe("RATE_LIMIT_EXCEEDED");
  115 |     expect(body).toHaveProperty("retryAfter");
  116 |   });
  117 | });
  118 | 
```