import { NextResponse } from "next/server";
import policy from "@/lib/policy.json";
import { recordApiRequest } from "@/server/observability/metrics";

export function jsonOk<T>(route: string, data: T, status = 200): NextResponse {
  recordApiRequest(route, status);
  return NextResponse.json(data, {
    status,
    headers: {
      "X-Policy-Version": policy.version,
      "Cache-Control": "no-store",
    },
  });
}

export function jsonError(route: string, message: string, status = 400): NextResponse {
  recordApiRequest(route, status);
  return NextResponse.json(
    { ok: false, error: message, policyVersion: policy.version },
    {
      status,
      headers: {
        "X-Policy-Version": policy.version,
        "Cache-Control": "no-store",
      },
    },
  );
}
