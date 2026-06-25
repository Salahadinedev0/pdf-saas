import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:3000";

test.describe("Security Pipeline E2E Tests: Quarantine & PDF Scanning", () => {
  
  test("1. Upload encrypted PDF -> should be flagged and quarantined", async ({ request }) => {
    // Encrypted PDF mock: has /Encrypt pattern in trailer
    const encryptedPdf = Buffer.from(
      "%PDF-1.5\n%\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \ntrailer\n<< /Size 3 /Root 1 0 R /Encrypt 12 0 R >>\nstartxref\n120\n%%EOF"
    );

    const res = await request.post(`${BASE_URL}/api/upload`, {
      multipart: {
        file: {
          name: "encrypted-invoice.pdf",
          mimeType: "application/pdf",
          buffer: encryptedPdf
        }
      }
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    
    expect(body).toHaveProperty("jobId");
    expect(body).toHaveProperty("isQuarantined", true);
    expect(body.storageKey).toContain("quarantine");
  });

  test("2. Upload suspicious PDF with embedded javascript -> should be flagged and quarantined", async ({ request }) => {
    // PDF with javascript block
    const jsPdf = Buffer.from(
      "%PDF-1.5\n%\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Names << /JavaScript << /Names [ (JS) << /S /JavaScript /JS (app.alert('malicious script code!');) >> ] >> >> >> >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \n0000000015 00000 n \n0000000068 00000 n \ntrailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n120\n%%EOF"
    );

    const res = await request.post(`${BASE_URL}/api/upload`, {
      multipart: {
        file: {
          name: "activeform-script.pdf",
          mimeType: "application/pdf",
          buffer: jsPdf
        }
      }
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    
    expect(body).toHaveProperty("jobId");
    expect(body).toHaveProperty("isQuarantined", true);
    expect(body.storageKey).toContain("quarantine");
  });
});
