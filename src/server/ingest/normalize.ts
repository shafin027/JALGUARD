import policy from "@/lib/policy.json";
import { haversineMeters, minutesBetween } from "@/lib/time";
import type { CitizenReport, DmaMaster, LandmarkEntry, ResolveMethod } from "@/lib/types";

const BANGLA_SCRIPT_RE = /[\u0980-\u09FF]/;
const BANGLISH_MARKERS = new Set([
  "pani",
  "kom",
  "nai",
  "nei",
  "matro",
  "ekdom",
  "khub",
  "ache",
  "ashena",
  "ashe",
  "puro",
  "raat",
  "chap",
  "e",
  "beribadh",
  "dhanmondi",
  "mirpur",
]);

const BILINGUAL_CANONICAL: Array<[RegExp, string]> = [
  [/পানি|pani|water/gi, " water "],
  [/নেই|নাই|nei|nai|\bno\b|dry/gi, " none "],
  [/চাপ|chap|pressure/gi, " pressure "],
  [/কম|kom|low|trickle|একদম|ekdom/gi, " low "],
  [/জলাবদ্ধতা|waterlogging|flood/gi, " waterlogging "],
  [/ধানমন্ডি\s*২৭|ধানমন্ডি\s*27|dhanmondi\s*(?:road\s*)?27/gi, " dhanmondi_27 "],
  [/ধানমন্ডি|dhanmondi/gi, " dhanmondi "],
  [/বেড়িবাঁধ|বেড়িবাধ|beribadh|beri\s*bandh|beribandh/gi, " beribadh "],
  [/মিরপুর[\s-]*১০|mirpur[\s-]*10/gi, " mirpur_10 "],
  [/wasa|line|পাইপ|pipe/gi, " line "],
];

export function detectCitizenLanguage(text: string): "bn" | "en" | "banglish" | "mixed" {
  const hasBangla = BANGLA_SCRIPT_RE.test(text);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const hasBanglish = tokens.some((t) => BANGLISH_MARKERS.has(t));
  const hasEnglish = tokens.some(
    (t) => !BANGLISH_MARKERS.has(t) && /^[a-z]{3,}$/.test(t) && !/^\d+$/.test(t),
  );

  if (hasBangla && (hasBanglish || hasEnglish)) return "mixed";
  if (hasBangla) return "bn";
  if (hasBanglish) return "banglish";
  return "en";
}

export function detectAmbiguousIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const mentionsFlood = /জলাবদ্ধতা|waterlogging|flood|drainage/.test(lower);
  const mentionsNoWater = /পানি\s*(নেই|নাই)|no\s+water|পানির\s*চাপ\s*কম|low\s+pressure/.test(lower);
  return mentionsFlood && mentionsNoWater;
}

export function canonicalTokens(text: string): string[] {
  let normalized = text.toLowerCase();
  for (const [pattern, replacement] of BILINGUAL_CANONICAL) {
    normalized = normalized.replace(pattern, replacement);
  }
  const stopWords = new Set(["the", "a", "an", "in", "at", "near", "help", "e", "o", "na", "খুব"]);
  return normalized
    .replace(/[^\p{L}\p{N}_]+/gu, " ")
    .split(/\s+/)
    .filter((tok) => tok.length > 1 && !stopWords.has(tok));
}

export function tokenSimilarity(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  const cosine = intersection / Math.sqrt(setA.size * setB.size);
  return Number(cosine.toFixed(4));
}

export function resolveReportDma(params: {
  dmaIdHint: string | null;
  landmark: string | null;
  text: string;
  lat: number | null;
  lon: number | null;
  landmarks: LandmarkEntry[];
  dmas: DmaMaster[];
}): { dmaResolved: string | null; resolveMethod: ResolveMethod } {
  const validDmaIds = new Set(params.dmas.map((d) => d.dmaId));
  if (params.dmaIdHint && validDmaIds.has(params.dmaIdHint)) {
    return { dmaResolved: params.dmaIdHint, resolveMethod: "hint" };
  }

  const combined = `${params.landmark ?? ""} ${params.text}`.toLowerCase();
  // Explicit ambiguity rule from Data_Pack/README.md:
  // "Mirpur" alone (without -10 / -12 / Pallabi) must be flagged for review rather than guessed.
  const mentionsMirpur = /mirpur|মিরপুর/.test(combined);
  const hasSpecificMirpur = /mirpur[\s-]*(10|12)|মিরপুর[\s-]*(১০|১২)|pallabi|পল্লবী/.test(combined);
  if (mentionsMirpur && !hasSpecificMirpur) {
    return { dmaResolved: null, resolveMethod: "review" };
  }

  let bestMatch: { dmaId: string; aliasLength: number } | null = null;
  for (const entry of params.landmarks) {
    const candidates = [entry.landmark, ...entry.aliases];
    for (const alias of candidates) {
      const normalizedAlias = alias.trim().toLowerCase();
      if (!normalizedAlias) continue;
      if (combined.includes(normalizedAlias)) {
        if (!bestMatch || normalizedAlias.length > bestMatch.aliasLength) {
          bestMatch = { dmaId: entry.dmaId, aliasLength: normalizedAlias.length };
        }
      }
    }
  }

  if (bestMatch) {
    return { dmaResolved: bestMatch.dmaId, resolveMethod: "gazetteer" };
  }

  if (params.lat !== null && params.lon !== null) {
    let nearest: { dmaId: string; dist: number } | null = null;
    for (const dma of params.dmas) {
      const dist = haversineMeters(params.lat, params.lon, dma.centroidLat, dma.centroidLon);
      if (!nearest || dist < nearest.dist) {
        nearest = { dmaId: dma.dmaId, dist };
      }
    }
    if (nearest && nearest.dist <= 2500) {
      return { dmaResolved: nearest.dmaId, resolveMethod: "coords" };
    }
  }

  return { dmaResolved: null, resolveMethod: "review" };
}

export function deduplicateReports(reports: CitizenReport[]): CitizenReport[] {
  const sorted = [...reports].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const groups = new Map<string, { root: CitizenReport; tokens: string[] }>();

  return sorted.map((report) => {
    const tokens = canonicalTokens(report.text);
    const explicitRoot = report.duplicateOf;

    if (explicitRoot && groups.has(explicitRoot)) {
      return {
        ...report,
        isDuplicate: true,
        dupGroup: explicitRoot,
      };
    }

    if (explicitRoot) {
      return {
        ...report,
        isDuplicate: true,
        dupGroup: explicitRoot,
      };
    }

    // Check similarity + time-window + same DMA against existing canonical roots
    for (const [groupId, candidate] of groups.entries()) {
      const sameDma =
        report.dmaResolved !== null &&
        candidate.root.dmaResolved !== null &&
        report.dmaResolved === candidate.root.dmaResolved;
      const withinWindow =
        minutesBetween(report.ts, candidate.root.ts) <= policy.thresholds.dedupWindowMinutes;
      if (!sameDma || !withinWindow) continue;

      const sim = tokenSimilarity(tokens, candidate.tokens);
      const exactSame =
        report.text.trim().toLowerCase() === candidate.root.text.trim().toLowerCase();
      // Cross-language or near-identical complaint check; keep distinct ambiguous intents separate
      if (exactSame || (report.ambiguousIntent === candidate.root.ambiguousIntent && sim >= 0.9)) {
        return {
          ...report,
          isDuplicate: true,
          dupGroup: groupId,
        };
      }
    }

    groups.set(report.reportId, { root: report, tokens });
    return {
      ...report,
      isDuplicate: false,
      dupGroup: report.reportId,
    };
  });
}
