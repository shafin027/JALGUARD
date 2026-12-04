import policy from "@/lib/policy.json";
import { minutesBetween } from "@/lib/time";
import type { CitizenReport, RoleContribution } from "@/lib/types";

export interface CitizenAssessment {
  dmaId: string;
  rawCount: number;
  uniqueCount: number;
  burstRawCount: number;
  burstUniqueCount: number;
  burstDetected: boolean;
  resolvedViaGazetteerCount: number;
  ambiguousIntentCount: number;
  languageMismatchCount: number;
  evidence: string[];
  score: number;
  contribution: RoleContribution;
}

export function assessCitizenRole(dmaId: string, allReports: CitizenReport[]): CitizenAssessment {
  const dmaReports = allReports
    .filter((r) => r.dmaResolved === dmaId)
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));

  if (dmaReports.length === 0) {
    return {
      dmaId,
      rawCount: 0,
      uniqueCount: 0,
      burstRawCount: 0,
      burstUniqueCount: 0,
      burstDetected: false,
      resolvedViaGazetteerCount: 0,
      ambiguousIntentCount: 0,
      languageMismatchCount: 0,
      evidence: [],
      score: 0.05,
      contribution: {
        roleId: "R3",
        roleName: "Citizen Signal NLP",
        status: "active",
        score: 0.05,
        summary: "No citizen complaints mapped to this DMA",
        signals: [],
      },
    };
  }

  const latestTs = dmaReports[dmaReports.length - 1]!.ts;
  const burstReports = dmaReports.filter(
    (r) => minutesBetween(r.ts, latestTs) <= policy.thresholds.burstWindowMinutes,
  );

  const uniqueGroupsAll = new Set(dmaReports.map((r) => r.dupGroup));
  const uniqueGroupsBurst = new Set(burstReports.map((r) => r.dupGroup));

  const rawCount = dmaReports.length;
  const uniqueCount = uniqueGroupsAll.size;
  const burstRawCount = burstReports.length;
  const burstUniqueCount = uniqueGroupsBurst.size;
  const burstDetected = burstUniqueCount >= policy.thresholds.burstUniqueThreshold;

  const resolvedViaGazetteerCount = burstReports.filter(
    (r) => r.resolveMethod === "gazetteer",
  ).length;
  const ambiguousIntentCount = burstReports.filter((r) => r.ambiguousIntent).length;
  const languageMismatchCount = dmaReports.filter(
    (r) => r.languageLabel !== r.languageDetected,
  ).length;

  const evidence: string[] = [];
  if (burstDetected) {
    evidence.push(`${burstRawCount} raw → ${burstUniqueCount} unique (dedup)`);
    evidence.push("burst in 18 min window");
    if (resolvedViaGazetteerCount > 0) {
      evidence.push(`${resolvedViaGazetteerCount} reports w/o hint resolved via gazetteer`);
    }
    if (ambiguousIntentCount > 0) {
      evidence.push(`${ambiguousIntentCount} mixed drainage/supply intent flagged`);
    }
  } else {
    const dupCount = burstRawCount - burstUniqueCount;
    const ids = burstReports
      .slice(0, 3)
      .map((r) => r.reportId.replace("RPT-", ""))
      .join("·");
    evidence.push(
      `RPT-${ids} (${burstRawCount} raw / ${burstUniqueCount} unique${dupCount > 0 ? `, ${dupCount} dup` : ""})`,
    );
  }

  const score = burstDetected
    ? 0.85
    : burstUniqueCount >= 2
      ? 0.55
      : burstUniqueCount === 1
        ? 0.25
        : 0.05;

  const summary = burstDetected
    ? `Citizen report burst (${burstRawCount} raw → ${burstUniqueCount} unique); ${resolvedViaGazetteerCount} gazetteer-resolved`
    : `${rawCount} report(s) normalized to ${uniqueCount} unique cluster(s)`;

  return {
    dmaId,
    rawCount,
    uniqueCount,
    burstRawCount,
    burstUniqueCount,
    burstDetected,
    resolvedViaGazetteerCount,
    ambiguousIntentCount,
    languageMismatchCount,
    evidence,
    score: Number(score.toFixed(2)),
    contribution: {
      roleId: "R3",
      roleName: "Citizen Signal NLP",
      status: "active",
      score: Number(score.toFixed(2)),
      summary,
      signals: evidence,
    },
  };
}
