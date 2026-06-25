import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./migrations",
  dialect: "turso", // As explicitly specified in task description
  dbCredentials: {
    url: process.env.NODE_ENV === "production"
      ? (process.env.TURSO_DATABASE_URL || "file:local.db")
      : "file:local.db",
    authToken: process.env.NODE_ENV === "production"
      ? (process.env.TURSO_AUTH_TOKEN || "")
      : "",
  },
  verbose: true,
  strict: true,
});
