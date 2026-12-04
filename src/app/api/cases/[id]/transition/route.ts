import { caseTransitionBodySchema } from "@/lib/schemas";
import { jsonError, jsonOk } from "@/server/api/http";
import { transitionCaseInStore } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const raw = (await request.json()) as unknown;
    const parsed = caseTransitionBodySchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(
        "/api/cases/[id]/transition",
        parsed.error.issues[0]?.message ?? "Invalid transition payload",
        400,
      );
    }

    const result = await transitionCaseInStore({
      caseId: id,
      ...parsed.data,
    });

    return jsonOk("/api/cases/[id]/transition", {
      ok: true,
      caseRecord: result.updatedCase,
      auditEntry: result.auditEntry,
      cases: result.bundle.cases,
      caseAudit: result.bundle.caseAudit,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to transition case";
    const status = message.includes("not found")
      ? 404
      : message.includes("Invalid transition")
        ? 409
        : 500;
    return jsonError("/api/cases/[id]/transition", message, status);
  }
}
