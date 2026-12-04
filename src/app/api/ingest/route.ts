import { z } from "zod";
import { jsonError, jsonOk } from "@/server/api/http";
import { readDataPackFile } from "@/server/ingest/csv";
import { ingestMetricsCsvInStore } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ingestBodySchema = z.object({
  mode: z.enum(["invalid_sample", "custom_csv"]).default("invalid_sample"),
  fileName: z.string().trim().min(1).max(120).optional(),
  csvText: z.string().max(100_000).optional(),
});

export async function POST(request: Request) {
  try {
    const raw = (await request.json().catch(() => ({}))) as unknown;
    const parsed = ingestBodySchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(
        "/api/ingest",
        parsed.error.issues[0]?.message ?? "Invalid ingest request",
        400,
      );
    }

    const csvText =
      parsed.data.mode === "custom_csv" && parsed.data.csvText
        ? parsed.data.csvText
        : readDataPackFile("samples", "invalid_ingest.csv");
    const fileName =
      parsed.data.mode === "custom_csv"
        ? (parsed.data.fileName ?? "custom_ingest.csv")
        : "samples/invalid_ingest.csv";

    const result = await ingestMetricsCsvInStore({ csvText, fileName });
    return jsonOk("/api/ingest", {
      ok: true,
      fileName,
      acceptedCount: result.acceptedCount,
      rejectedCount: result.rejects.length,
      rejects: result.rejects,
      allRejects: result.bundle.ingestRejects,
      queue: result.bundle.queue,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed";
    return jsonError("/api/ingest", message, 500);
  }
}
