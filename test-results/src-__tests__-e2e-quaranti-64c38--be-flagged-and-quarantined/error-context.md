# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: src/__tests__/e2e/quarantine.spec.ts >> Security Pipeline E2E Tests: Quarantine & PDF Scanning >> 2. Upload suspicious PDF with embedded javascript -> should be flagged and quarantined
- Location: src/__tests__/e2e/quarantine.spec.ts:31:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 500
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | const BASE_URL = "http://localhost:3000";
  4  | 
  5  | test.describe("Security Pipeline E2E Tests: Quarantine & PDF Scanning", () => {
  6  |   
  7  |   test("1. Upload encrypted PDF -> should be flagged and quarantined", async ({ request }) => {
  8  |     // Encrypted PDF mock: has /Encrypt pattern in trailer
  9  |     const encryptedPdf = Buffer.from(
  10 |       "%PDF-1.5\n%\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \ntrailer\n<< /Size 3 /Root 1 0 R /Encrypt 12 0 R >>\nstartxref\n120\n%%EOF"
  11 |     );
  12 | 
  13 |     const res = await request.post(`${BASE_URL}/api/upload`, {
  14 |       multipart: {
  15 |         file: {
  16 |           name: "encrypted-invoice.pdf",
  17 |           mimeType: "application/pdf",
  18 |           buffer: encryptedPdf
  19 |         }
  20 |       }
  21 |     });
  22 | 
  23 |     expect(res.status()).toBe(200);
  24 |     const body = await res.json();
  25 |     
  26 |     expect(body).toHaveProperty("jobId");
  27 |     expect(body).toHaveProperty("isQuarantined", true);
  28 |     expect(body.storageKey).toContain("quarantine");
  29 |   });
  30 | 
  31 |   test("2. Upload suspicious PDF with embedded javascript -> should be flagged and quarantined", async ({ request }) => {
  32 |     // PDF with javascript block
  33 |     const jsPdf = Buffer.from(
  34 |       "%PDF-1.5\n%\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Names << /JavaScript << /Names [ (JS) << /S /JavaScript /JS (app.alert('malicious script code!');) >> ] >> >> >> >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \n0000000015 00000 n \n0000000068 00000 n \ntrailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n120\n%%EOF"
  35 |     );
  36 | 
  37 |     const res = await request.post(`${BASE_URL}/api/upload`, {
  38 |       multipart: {
  39 |         file: {
  40 |           name: "activeform-script.pdf",
  41 |           mimeType: "application/pdf",
  42 |           buffer: jsPdf
  43 |         }
  44 |       }
  45 |     });
  46 | 
> 47 |     expect(res.status()).toBe(200);
     |                          ^ Error: expect(received).toBe(expected) // Object.is equality
  48 |     const body = await res.json();
  49 |     
  50 |     expect(body).toHaveProperty("jobId");
  51 |     expect(body).toHaveProperty("isQuarantined", true);
  52 |     expect(body.storageKey).toContain("quarantine");
  53 |   });
  54 | });
  55 | 
```