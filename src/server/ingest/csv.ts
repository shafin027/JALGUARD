import fs from "node:fs";
import path from "node:path";

export type RawCsvRow = Record<string, string>;

export function parseCsvRecords(content: string): { headers: string[]; rows: RawCsvRow[] } {
  const cleaned = content.replace(/^\uFEFF/, "");
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '"') {
      if (inQuotes && cleaned[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && cleaned[i + 1] === "\n") i++;
      if (current.length > 0) {
        lines.push(current);
        current = "";
      }
      continue;
    }
    current += ch;
  }
  if (current.trim().length > 0) {
    lines.push(current);
  }

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const splitRow = (line: string): string[] => {
    const cells: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
        continue;
      }
      if (ch === "," && !quoted) {
        cells.push(cell.trim());
        cell = "";
        continue;
      }
      cell += ch;
    }
    cells.push(cell.trim());
    return cells;
  };

  const headers = splitRow(lines[0] ?? "");
  const rows: RawCsvRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const values = splitRow(lines[r] ?? "");
    const record: RawCsvRow = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (key) {
        record[key] = values[c] ?? "";
      }
    }
    rows.push(record);
  }
  return { headers, rows };
}

export function resolveDataPackPath(...segments: string[]): string {
  return path.join(process.cwd(), "Data_Pack", ...segments);
}

export function readDataPackFile(...segments: string[]): string {
  return fs.readFileSync(resolveDataPackPath(...segments), "utf8");
}
