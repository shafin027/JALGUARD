import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "password",
      "token",
      "secret",
      "apikey",
      "authorization",
      "*.password",
      "*.token",
      "*.secret",
      "*.DATABASE_URL",
      "*.SUPABASE_URI",
      "*.SUPABASE_SECRET_KEY",
    ],
    censor: "[REDACTED]",
  },
  base: { service: "jalguard-command" },
});

export type AuditEventName =
  | "ingest.accepted"
  | "ingest.rejected"
  | "fusion.decision"
  | "case.transition"
  | "role.gap"
  | "replay.executed"
  | "resilience.toggled";

export function logPlatformEvent(event: AuditEventName, details: Record<string, unknown>): void {
  logger.info({ event, ...details });
}
