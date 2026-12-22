import { defineConfig } from "drizzle-kit";

// "npm run db:generate" writes a migration after a schema change. The server runs new ones when it starts.
export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
});
