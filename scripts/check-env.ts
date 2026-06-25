import { execSync } from "child_process";

console.log("=== CONTAINER ENVIRONMENT DIAGNOSTIC ===");
const commands = ["gs -v", "convert -version", "jpegoptim --version", "optipng --version"];
for (const cmd of commands) {
  try {
    const out = execSync(cmd).toString().trim();
    console.log(`✅ [${cmd.split(" ")[0]}]: Available!\n`, out.substring(0, 150));
  } catch (err: any) {
    console.log(`❌ [${cmd.split(" ")[0]}]: Not Available. Reason:`, err.message || err);
  }
}
