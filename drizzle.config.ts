import { defineConfig } from "drizzle-kit";

const dbUrl = process.env.DATABASE_URL ?? process.env.SUPABASE_URI ?? "";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./supabase/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: dbUrl,
  },
});
