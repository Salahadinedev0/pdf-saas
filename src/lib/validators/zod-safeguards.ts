import { z } from "zod";

/**
 * Standard security safeguards utility.
 * Protects inputs from fuzzing payloads, XSS, Path Traversal, and SQL injection patterns.
 */

// Basic pattern detection
const SQL_INJECTION_PATTERN = /\b(SELECT|UNION|INSERT|UPDATE|DELETE|DROP|ALTER|OR|AND)\b|['"`;]--|\/\*/i;
const PATH_TRAVERSAL_PATTERN = /(\.\.\/|\.\.\\|%2e%2e%2f|%2e%2e%5c)/i;
const XSS_JS_PATTERN = /(<script\b[^>]*>|javascript:|onerror=|onload=|eval\(|alert\()/i;

/**
 * Safe String validator that checks for XSS payloads, path traversals or SQL injections.
 */
export const safeguardedString = (fieldName: string = "Value") => {
  return z.string().superRefine((val, ctx) => {
    // 1. Check for malicious scripting (XSS / SQL Injection in text inputs)
    if (XSS_JS_PATTERN.test(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${fieldName} contains illegal scripting or XSS keywords.`,
      });
    }

    // 2. Check for SQL Injection patterns if input string is generic text
    if (SQL_INJECTION_PATTERN.test(val) && (val.includes("'") || val.includes("\"") || val.includes(";") || val.includes("--") || val.toUpperCase().includes("UNION") || val.toUpperCase().includes("DROP") || val.toUpperCase().includes("SELECT"))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${fieldName} contains suspicious SQL keywords and characters.`,
      });
    }

    // 3. Check for Path Traversal attempts
    if (PATH_TRAVERSAL_PATTERN.test(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${fieldName} contains illegal parent path references (path traversal).`,
      });
    }
  });
};

/**
 * Job UUIDv4 validation schema (blocks any directory traversal / arbitrary file system lookups)
 */
export const safeJobIdSchema = z.string().uuid({
  message: "Invalid Job ID format. Must be a secure UUIDv4."
}).superRefine((val, ctx) => {
  if (PATH_TRAVERSAL_PATTERN.test(val) || val.includes("/") || val.includes("\\")) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Job ID contains invalid directories or path traversal characters."
    });
  }
});
