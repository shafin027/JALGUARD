import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

let cachedSql: Sql | null = null;
let cachedDb: PostgresJsDatabase<typeof schema> | null = null;

type PgProbeResult = {
  connected: boolean;
  mode: "pooler" | "direct" | "none";
  diagnostic: string;
};

const PG_PROBE_TTL_OK_MS = 10_000;
const PG_PROBE_TTL_ERR_MS = 15_000;
let cachedPgProbe: { result: PgProbeResult; expiresAt: number } | null = null;
let inFlightPgProbe: Promise<PgProbeResult> | null = null;

export function getPostgresUrl(): string | null {
  const url = process.env.DATABASE_URL || process.env.SUPABASE_URI || "";
  return url.trim() ? url.trim() : null;
}

export function isSupabasePoolerUrl(url: string): boolean {
  return url.includes("pooler.supabase.com");
}

export function isDirectIpv6SupabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.startsWith("db.") && parsed.hostname.endsWith(".supabase.co");
  } catch {
    return false;
  }
}

export function getDb(): PostgresJsDatabase<typeof schema> | null {
  const url = getPostgresUrl();
  if (!url) return null;

  if (!cachedDb) {
    const needsSsl = url.includes("supabase.co") || url.includes("supabase.com");
    cachedSql = postgres(url, {
      max: 10,
      prepare: false, // Required for Supabase Supavisor transaction pooler (port 6543)
      idle_timeout: 20,
      connect_timeout: isDirectIpv6SupabaseUrl(url) ? 2 : 5,
      ssl: needsSsl ? "require" : undefined,
    });
    cachedDb = drizzle(cachedSql, { schema });
  }
  return cachedDb;
}

export async function testPostgresConnection(): Promise<PgProbeResult> {
  if (cachedPgProbe && Date.now() < cachedPgProbe.expiresAt) {
    return cachedPgProbe.result;
  }
  if (inFlightPgProbe) {
    return inFlightPgProbe;
  }

  inFlightPgProbe = (async (): Promise<PgProbeResult> => {
    const url = getPostgresUrl();
    if (!url) {
      return {
        connected: false,
        mode: "none",
        diagnostic: "Neither DATABASE_URL nor SUPABASE_URI is configured.",
      };
    }

    const mode = isSupabasePoolerUrl(url) ? "pooler" : "direct";
    try {
      const db = getDb();
      if (!db || !cachedSql) {
        return { connected: false, mode, diagnostic: "Database client unavailable." };
      }
      await cachedSql`SELECT 1`;
      const okResult: PgProbeResult = {
        connected: true,
        mode,
        diagnostic: "PostgreSQL connection healthy.",
      };
      cachedPgProbe = { result: okResult, expiresAt: Date.now() + PG_PROBE_TTL_OK_MS };
      return okResult;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const hint = isDirectIpv6SupabaseUrl(url)
        ? " (db.<ref>.supabase.co is IPv6-only; use Supabase Pooler URI in DATABASE_URL for IPv4 & Vercel)."
        : "";
      const errResult: PgProbeResult = {
        connected: false,
        mode,
        diagnostic: `${message}${hint}`,
      };
      cachedPgProbe = { result: errResult, expiresAt: Date.now() + PG_PROBE_TTL_ERR_MS };
      return errResult;
    }
  })().finally(() => {
    inFlightPgProbe = null;
  });

  return inFlightPgProbe;
}
