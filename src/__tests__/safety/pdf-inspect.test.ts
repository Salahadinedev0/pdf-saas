import { inspectPdf } from "../../lib/safety/pdf-inspect";

// Helper assert function
function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`❌ Test Assertion Failed: ${message}`);
  }
}

async function runTests() {
  console.log("==================================================");
  console.log("🧪 RUNNING PDF SAFETY INSPECTION TESTS...       ");
  console.log("==================================================");

  // 1. Clean PDF Test
  console.log("👉 Test 1: Clean PDF file");
  const cleanBuffer = Buffer.from(
    "%PDF-1.5\n%\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \n0000000015 00000 n \n0000000068 00000 n \ntrailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n120\n%%EOF"
  );
  const profileClean = await inspectPdf(cleanBuffer);
  console.log("   Profile results:", JSON.stringify(profileClean));
  assert(profileClean.encrypted === false, "Clean PDF should not be encrypted");
  assert(profileClean.hasJS === false, "Clean PDF should not contain JS");
  assert(profileClean.hasForms === false, "Clean PDF should not contain forms");
  console.log("   ✅ Clean PDF tests passed!");

  // 2. JavaScript PDF Test
  console.log("👉 Test 2: PDF file with embedded JS");
  const jsBuffer = Buffer.from(
    "%PDF-1.5\n%\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Names << /JavaScript << /Names [ (JS) << /S /JavaScript /JS (app.alert('Hello');) >> ] >> >> >> >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \n0000000015 00000 n \n0000000068 00000 n \ntrailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n120\n%%EOF"
  );
  const profileJS = await inspectPdf(jsBuffer);
  console.log("   Profile results:", JSON.stringify(profileJS));
  assert(profileJS.hasJS === true, "JS PDF should be detected with hasJS: true");
  console.log("   ✅ JS PDF tests passed!");

  // 3. Encrypted / Bad PDF Test
  console.log("👉 Test 3: Encrypted / Bad PDF file triggering Password Exception");
  // A password exception is typically thrown when a PDF trailer lists '/Encrypt' filter
  const badBuffer = Buffer.from(
    "%PDF-1.5\n%\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \ntrailer\n<< /Size 3 /Root 1 0 R /Encrypt 12 0 R >>\nstartxref\n120\n%%EOF"
  );
  const profileBad = await inspectPdf(badBuffer);
  console.log("   Profile results:", JSON.stringify(profileBad));
  assert(profileBad.encrypted === true, "Encrypted PDF should have encrypted: true");
  console.log("   ✅ Encrypted PDF tests passed!");

  console.log("==================================================");
  console.log("🎉 ALL PDF SAFETY INSPECTION TESTS PASSED!       ");
  console.log("==================================================");
  process.exit(0);
}

runTests().catch((err) => {
  console.error("❌ Tests execution failed:", err);
  process.exit(1);
});
