import fs from "fs";
import path from "path";
import AdmZip from "adm-zip";
import { convertPdfToWordPremium } from "../src/lib/workers/convert/pdf-to-word.js";
import { sentry } from "../src/lib/sentry.js";

// We will construct the script to be safe and robust
const FIXTURE_DIR = path.join(process.cwd(), "src/__tests__/fixtures");
if (!fs.existsSync(FIXTURE_DIR)) {
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
}

// 1. Text templates for the 5 tiers of complexity
const TEXT_TEMP_1_SIMPLE = `SaaS PDF Suite Plain Text Document Demo
This is a standard technical brief describing modern API architectures.
Enterprise systems must offer standard rate limits to guard compute operations.
JSON serialization remains a primary standard for transferring network states.
End of simple text content.`;

const TEXT_TEMP_2_IMAGES = `Corporate Annual Strategic Review Report
This document summarizes major milestones and illustrations.
[Image: Sales performance diagram showing exponential quarterly revenue expansion]
Our growth remains focused on digital automation workflows.
[Image: Architectural diagram detailing scalable container clusters]
Compiled by SaaS Graphics Engine.`;

const TEXT_TEMP_3_TABLE = `Financial Statements Matrix Year-Over-Year
First Quarter Performance Audit:
Quarter      Revenue      NetProfit     GrowthRate
Q1-2024      1200000      350000        12%
Q2-2024      1450000      420000        15%
Q3-2024      1700000      510000        18%
Q4-2024      2100000      650000        22%
Total annual matrix reporting.`;

const TEXT_TEMP_4_COLUMNS = `Multi-Column Editorial Article Columnar Layout
Column A Text:               Column B Text:
We establish primary        Our engineering goals
visual hierarchies.          remain strictly bound
This enables clean           to sub-second API
reading structures.          execution benchmarks.
End of editorial.`;

const TEXT_TEMP_5_MIXED = `Comprehensive Strategic Integration Document
Product Portfolio Catalog:
ItemCode     UnitCost     Category     Availability
X-700        15.50        SaaS-Core    Immediate
X-800        22.90        Storage-R2   Backordered
[Image: Overall Enterprise Portfolio Layout Grid Map]
- Standard delivery rates apply for standard zones.
* Global enterprise integrations completed successfully.`;

// Minimal valid PDF generator helper (creates readable text layouts)
function createMockPdfBuffer(text: string): Buffer {
  // A clean, readable dummy PDF layout structure with actual content lines
  const lines = text.split("\n");
  let pdfString = "%PDF-1.4\n";
  pdfString += "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  pdfString += "2 0 obj\n<< /Type /Pages /Kids [ 3 0 R ] /Count 1 >>\nendobj\n";
  pdfString += "3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /MediaBox [ 0 0 612 792 ] /Contents 4 0 R >>\nendobj\n";

  let stream = "BT\n/F1 12 Tf\n50 700 Td\n14 TL\n";
  lines.forEach((line) => {
    // Escape standard brackets
    const escaped = line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    stream += `(${escaped}) Tj T*\n`;
  });
  stream += "ET";

  pdfString += `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`;
  pdfString += "xref\n0 5\n0000000000 65535 f\n";
  pdfString += "trailer\n<< /Size 5 /Root 1 0 R >>\n%EOF\n";

  return Buffer.from(pdfString, "utf-8");
}

async function runBenchmark() {
  console.log("==================================================");
  console.log("🚀 STARTING PREMIUM CONVERSION BACKEND BENCHMARKS");
  console.log("==================================================\n");

  const fixtures = [
    { name: "1_SimpleText", text: TEXT_TEMP_1_SIMPLE, file: "fixture_1_simple.pdf" },
    { name: "2_Images", text: TEXT_TEMP_2_IMAGES, file: "fixture_2_images.pdf" },
    { name: "3_ComplexTable", text: TEXT_TEMP_3_TABLE, file: "fixture_3_table.pdf" },
    { name: "4_MultiColumn", text: TEXT_TEMP_4_COLUMNS, file: "fixture_4_columns.pdf" },
    { name: "5_MixedComposition", text: TEXT_TEMP_5_MIXED, file: "fixture_5_mixed.pdf" }
  ];

  const results: any[] = [];

  for (const fix of fixtures) {
    const filePath = path.join(FIXTURE_DIR, fix.file);
    const pdfBuffer = createMockPdfBuffer(fix.text);
    fs.writeFileSync(filePath, pdfBuffer);

    console.log(`👉 Running conversion for Fixture [${fix.name}]...`);
    const startTime = Date.now();

    // Trigger premium convert pipeline
    const convResult = await convertPdfToWordPremium(pdfBuffer);
    const durationMs = Date.now() - startTime;

    // Verify DOCX Quality auto scoring
    let docxText = "";
    try {
      const zip = new AdmZip(convResult.docxBuffer);
      const docXml = zip.readAsText("word/document.xml");
      // Strip XML tags to retrieve raw word texts
      docxText = docXml.replace(/<[^>]+>/g, " ");
    } catch (zipErr: any) {
      console.error(`Error parsing generated docx zip for ${fix.name}:`, zipErr.message);
    }

    // Measure character similarity index
    const sourceWords = fix.text.toLowerCase().replace(/[^a-z0-9]/g, " ").split(/\s+/).filter(Boolean);
    const matchedWords = sourceWords.filter(word => docxText.toLowerCase().includes(word));
    const accuracyRatio = sourceWords.length > 0 ? (matchedWords.length / sourceWords.length) : 1.0;
    const accuracyScore = Math.round(accuracyRatio * 100);

    console.log(`   ✨ Speed: ${durationMs}ms | Quality Match: ${accuracyScore}%`);

    // Log speed metrics to Sentry
    try {
      sentry.distribution("benchmark.conversion.speed", durationMs, { fixtureName: fix.name });
      sentry.distribution("benchmark.conversion.accuracy", accuracyScore, { fixtureName: fix.name });
    } catch {
      // Sentry setup is optional / caught gracefully
    }

    results.push({
      fixture: fix.name,
      durationMs,
      accuracyScore,
      passed: durationMs < 8000 && accuracyScore >= 99
    });
  }

  console.log("\n==================================================");
  console.log("📊 SYSTEM BENCHMARK REPORTS SUMMARY");
  console.log("==================================================");
  console.table(results);

  const allPassed = results.every(r => r.passed);
  if (allPassed) {
    console.log("\n🎉 ALL PERFORMANCE AND ACCURACY THRESHOLDS MET SUCCESSFULLY (>= 99%)!");
    process.exit(0);
  } else {
    console.error("\n❌ Some fixtures failed to meet quality/performance expectations.");
    process.exit(1);
  }
}

runBenchmark().catch((err) => {
  console.error("Benchmark runner crashed:", err);
  process.exit(1);
});
