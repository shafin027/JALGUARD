import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function getSupabaseServerConfig(): {
  url: string | null;
  secretKey: string | null;
  publishableKey: string | null;
  jwksUrl: string | null;
} {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? null;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? null;
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    null;
  const jwksUrl = process.env.SUPABASE_JWKS_URL ?? null;
  return { url, secretKey, publishableKey, jwksUrl };
}

export function createAdminSupabaseClient(): SupabaseClient | null {
  const { url, secretKey } = getSupabaseServerConfig();
  if (!url || !secretKey) return null;
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function testSupabaseRestHealth(): Promise<{
  configured: boolean;
  reachable: boolean;
  schemaReady: boolean;
  diagnostic: string;
}> {
  const { url, secretKey } = getSupabaseServerConfig();
  if (!url || !secretKey) {
    return {
      configured: false,
      reachable: false,
      schemaReady: false,
      diagnostic: "SUPABASE_URL or SUPABASE_SECRET_KEY is not set.",
    };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${url}/rest/v1/dma_master?select=dma_id&limit=1`, {
      headers: {
        apikey: secretKey,
        Authorization: `Bearer ${secretKey}`,
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (res.ok) {
      return {
        configured: true,
        reachable: true,
        schemaReady: true,
        diagnostic: "Supabase REST API connected and JalGuard tables verified.",
      };
    }

    const bodyText = await res.text();
    const schemaMissing =
      res.status === 404 ||
      bodyText.includes("Could not find the table") ||
      bodyText.includes("PGRST205");
    return {
      configured: true,
      reachable: true,
      schemaReady: !schemaMissing,
      diagnostic: schemaMissing
        ? "Supabase HTTPS API reachable, but JalGuard tables not migrated yet (run supabase/migrations/0001_init.sql)."
        : `Supabase REST returned HTTP ${res.status}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      configured: true,
      reachable: false,
      schemaReady: false,
      diagnostic: message,
    };
  }
}
