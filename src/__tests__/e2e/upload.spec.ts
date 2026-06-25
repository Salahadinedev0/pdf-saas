import { test, expect } from "@playwright/test";

const BASE_URL = "http://localhost:3000";

test.describe("API E2E Tests: File Upload & Conversions validation pipeline", () => {
  
  test("1. Upload valid PDF file -> should return 200 with jobId and allowed target formats", async ({ request }) => {
    // PDF Magic bytes header: %PDF
    const pdfBuffer = Buffer.concat([
      Buffer.from("%PDF-1.5\n"),
      Buffer.alloc(100) // general dummy content filler
    ]);

    const res = await request.post(`${BASE_URL}/api/upload`, {
      multipart: {
        file: {
          name: "resume.pdf",
          mimeType: "application/pdf",
          buffer: pdfBuffer
        }
      }
    });

    expect(res.status()).toBe(200);
    const body = await res.json();
    
    expect(body).toHaveProperty("jobId");
    expect(body).toHaveProperty("expiresAt");
    expect(body).toHaveProperty("sourceFormat", "pdf");
    expect(body.allowedTargets).toContain("docx");
  });

  test("2. Upload invalid executable format (.exe) -> should block and return 415", async ({ request }) => {
    // EXE Magic bytes header: MZ
    const exeBuffer = Buffer.from("MZ900000abcde_custom_exe_bytes...");

    const res = await request.post(`${BASE_URL}/api/upload`, {
      multipart: {
        file: {
          name: "installer.exe",
          mimeType: "application/x-msdownload",
          buffer: exeBuffer
        }
      }
    });

    expect(res.status()).toBe(415);
    const body = await res.json();
    expect(body.error).toContain("magic bytes");
  });

  test("3. Upload oversized payload file exceeding 50MB -> should return 413", async ({ request }) => {
    // Create an artificial oversized buffer (51 Megabytes)
    const largeBuffer = Buffer.concat([
      Buffer.from("%PDF-1.5\n"),
      Buffer.alloc(51 * 1024 * 1024)
    ]);

    const res = await request.post(`${BASE_URL}/api/upload`, {
      multipart: {
        file: {
          name: "huge_file.pdf",
          mimeType: "application/pdf",
          buffer: largeBuffer
        }
      }
    });

    expect(res.status()).toBe(413);
    const body = await res.json();
    expect(body.code).toBe("FILE_TOO_LARGE");
  });

  test("4. Upload 6 times rapidly -> 6th request should yield 429 too many requests", async ({ request }) => {
    const pdfBuffer = Buffer.concat([
      Buffer.from("%PDF-1.5\n"),
      Buffer.alloc(50)
    ]);

    const ipOverrideIndex = Math.floor(Math.random() * 10000);
    const mockIp = `192.168.10.${ipOverrideIndex}`;

    // Fire 6 consecutive upload attempts carrying identical trace/simulation headers to hit sliding limits (Limit 5/h)
    const responses = [];
    for (let i = 0; i < 6; i++) {
      const res = await request.post(`${BASE_URL}/api/upload`, {
        headers: {
          "x-forwarded-for": mockIp
        },
        multipart: {
          file: {
            name: `sequential_doc_${i}.pdf`,
            mimeType: "application/pdf",
            buffer: pdfBuffer
          }
        }
      });
      responses.push(res);
    }

    // First 5 attempts should successfully pass validation and limits
    for (let i = 0; i < 5; i++) {
      expect(responses[i].status()).toBe(200);
    }

    // The 6th immediate back-to-back attempt from the same client IP must return HTTP status 429 with retry period headers
    const lastRes = responses[5];
    expect(lastRes.status()).toBe(429);
    
    const headers = lastRes.headers();
    expect(headers).toHaveProperty("retry-after");
    
    const body = await lastRes.json();
    expect(body.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(body).toHaveProperty("retryAfter");
  });
});
