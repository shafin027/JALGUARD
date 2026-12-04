import fs from "node:fs";
import path from "node:path";

export function loadLocalEnv(): void {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    if (!key || process.env[key] !== undefined) continue;
    const val = (m[2] ?? "").trim().replace(/^["']|["']$/g, "");
    process.env[key] = val;
  }
}
