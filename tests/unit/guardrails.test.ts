import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyScenarioToBundle } from "@/server/replay/scenarios";

const BANNED_OUTPUT_TERMS = [/\btheft\b/i, /\bfraud\b/i, /illegal use proven/i, /confirmed leak/i];

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(full));
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

describe("disqualification wording guardrails", () => {
  it("never emits forbidden accusation/verdict strings across scenarios A-E", () => {
    for (const sc of ["base", "a", "b", "c", "d", "e"] as const) {
      const bundle = applyScenarioToBundle(sc);
      const serialized = JSON.stringify({
        queue: bundle.queue,
        fusionLog: bundle.fusionLog,
        cases: bundle.cases,
      });
      for (const pattern of BANNED_OUTPUT_TERMS) {
        expect(serialized).not.toMatch(pattern);
      }
    }
  });

  it("UI components avoid forbidden verdict language", () => {
    const uiFiles = walkTsFiles(path.join(process.cwd(), "src", "components"));
    for (const file of uiFiles) {
      const content = fs.readFileSync(file, "utf8");
      for (const pattern of BANNED_OUTPUT_TERMS) {
        expect(content).not.toMatch(pattern);
      }
    }
  });
});
