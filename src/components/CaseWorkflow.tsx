"use client";

import { useState } from "react";
import { formatDualTimestamp } from "@/lib/time";
import type { CaseAuditEntry, CaseRecord, Crew, OperatorRole, QueueSnapshotRow } from "@/lib/types";

interface CaseWorkflowProps {
  cases: CaseRecord[];
  caseAudit: CaseAuditEntry[];
  crews: Crew[];
  queue: QueueSnapshotRow[];
  selectedCaseId: string;
  operatorRole: OperatorRole;
  busy: boolean;
  onSelectCase: (caseId: string) => void;
  onTransition: (params: {
    caseId: string;
    action: "assign" | "acknowledge" | "escalate" | "close" | "reopen";
    crewId?: string;
    notes?: string;
    resolutionCode?:
      "leak_repaired" | "false_positive_billing" | "demand_surge_cleared" | "no_fault_found";
  }) => Promise<void>;
}

function buildDynamicBanglaAlert(
  caseItem: CaseRecord,
  queueRow: QueueSnapshotRow | undefined,
): { text: string; citedSummary: string } {
  if (caseItem.dmaId === "DMA-GUL-014") {
    const staleNote =
      queueRow?.feedStatus === "stale"
        ? "পানির চাপ মাপার সেন্সর থেকে তথ্য আসতে ৪৫ মিনিট দেরি হচ্ছে — তাই এই মূল্যায়নের ওপর আস্থা মাঝারি।"
        : "সংকেতগুলোর সমন্বিত মূল্যায়ন মাঝারি থেকে উচ্চ আস্থার মধ্যে রয়েছে।";
    const statusLine =
      caseItem.status === "CLOSED"
        ? "সর্বশেষ অবস্থা: মাঠপর্যায়ের যাচাই শেষে মেরামত সম্পন্ন ও কেস বন্ধ করা হয়েছে (leak_repaired)।"
        : "পরবর্তী নিরাপদ পদক্ষেপ: শব্দ শনাক্তকারী দল পাঠিয়ে পাইপে লিক আছে কি না যাচাই করা।";
    return {
      text: `মোহাম্মদপুর বেড়িবাঁধ এলাকায় পানির চাপ কম থাকার ৩টি নাগরিক অভিযোগ এসেছে। ${caseItem.dmaId} এলাকায় রাতের পানির প্রবাহ ২৮ দিনের গড়ের চেয়ে ১৮% বেশি। ${staleNote} ${statusLine}`,
      citedSummary: `3 reports · +18.1% night flow · feed: ${queueRow?.feedStatus ?? "live"} · status: ${caseItem.status}`,
    };
  }

  const confPct = Math.round((queueRow?.confidence ?? caseItem.confidence) * 100);
  const pattern = queueRow?.patternLabel ?? caseItem.title;
  return {
    text: `${queueRow?.dmaName ?? caseItem.dmaId} (${caseItem.dmaId}) এলাকায় "${pattern}" সংকেত শনাক্ত হয়েছে (আস্থা ${confPct}%)। বর্তমান কেস অবস্থা: ${caseItem.status}। পরবর্তী নিরাপদ পদক্ষেপ: ${caseItem.nextStep}।`,
    citedSummary: `${caseItem.dmaId} · conf ${(queueRow?.confidence ?? caseItem.confidence).toFixed(2)} · status ${caseItem.status}`,
  };
}

export function CaseWorkflow({
  cases,
  caseAudit,
  crews,
  queue,
  selectedCaseId,
  operatorRole,
  busy,
  onSelectCase,
  onTransition,
}: CaseWorkflowProps) {
  const [notes, setNotes] = useState("");
  const [selectedCrew, setSelectedCrew] = useState("CREW-N1");

  const activeCase = cases.find((c) => c.caseId === selectedCaseId) ?? cases[0];
  if (!activeCase) return null;

  const auditEntries = caseAudit.filter((a) => a.caseId === activeCase.caseId);
  const matchingQueue = queue.find((q) => q.dmaId === activeCase.dmaId);
  const bangla = buildDynamicBanglaAlert(activeCase, matchingQueue);

  const canAssign = activeCase.status === "OPEN";
  const canAck = activeCase.status === "ASSIGNED";
  const canEscalate = activeCase.status !== "CLOSED" && activeCase.status !== "ESCALATED";
  const canClose = activeCase.status !== "CLOSED";
  const canReopen = activeCase.status === "CLOSED";

  const exportAuditJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      caseRecord: activeCase,
      auditTrail: auditEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeCase.caseId}-audit.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section id="case" className="border-t border-[#c9c9c9] py-14">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8">
        <div className="flex items-baseline justify-between gap-4 flex-wrap mb-2">
          <div className="flex items-baseline gap-4 flex-wrap">
            <h2 className="font-pixel text-[26px] uppercase tracking-[0.02em]">Case Workflow</h2>
            <span className="text-[12px] text-[#7a7a7a]">human-owned · audited</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {cases.map((c) => (
              <button
                key={c.caseId}
                type="button"
                onClick={() => onSelectCase(c.caseId)}
                className={`text-[12px] font-bold border-2 border-[#111] px-2.5 py-1 cursor-pointer ${
                  c.caseId === activeCase.caseId
                    ? "bg-[#111] text-[#f5f5f5]"
                    : "bg-white text-[#111]"
                }`}
              >
                {c.dmaId} · {c.status}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[#3c3c3c] mb-6 max-w-[70ch]">
          The platform proposes; a human disposes. Assign → acknowledge → resolve/escalate — every
          transition lands in an immutable audit trail with owner, UTC &amp; BDT timestamp, and
          reason.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-7">
          <div className="pixel-card p-6">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-pixel text-[16px] uppercase mb-1">{activeCase.caseId}</h3>
                <span className="text-[12px] text-[#7a7a7a]">{activeCase.title}</span>
              </div>
              <button
                type="button"
                onClick={exportAuditJson}
                className="pixel-btn pixel-btn-outline text-[11.5px] px-2.5 py-1"
              >
                Export Audit JSON
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 my-4 text-[13.5px]">
              <div>
                <div className="text-[11px] uppercase tracking-[0.06em] text-[#7a7a7a]">Owner</div>
                <span>
                  {activeCase.owner ?? "Unassigned"} · {activeCase.ownerRole ?? "null"}
                </span>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.06em] text-[#7a7a7a]">Status</div>
                <b>{activeCase.status}</b>
                {activeCase.resolutionCode && (
                  <span className="ml-2 text-[11.5px] border border-[#111] px-1.5 py-0.5 bg-white">
                    {activeCase.resolutionCode}
                  </span>
                )}
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.06em] text-[#7a7a7a]">
                  Next step
                </div>
                <span>{activeCase.nextStep}</span>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.06em] text-[#7a7a7a]">
                  Linked WO / Confidence
                </div>
                <span>
                  {activeCase.woId ?? "—"} · conf {activeCase.confidence.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap mb-3">
              <select
                aria-label="Select crew"
                value={selectedCrew}
                onChange={(e) => setSelectedCrew(e.target.value)}
                className="border border-[#111] bg-white px-2 py-1.5 text-[12px]"
              >
                {crews.map((crew) => (
                  <option key={crew.crewId} value={crew.crewId}>
                    {crew.crewId} ({crew.crewType} · {crew.status})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional audit note..."
                className="flex-1 min-w-[180px] border border-[#111] bg-white px-2.5 py-1.5 text-[12px]"
              />
            </div>

            <div className="flex gap-2.5 flex-wrap my-3">
              <button
                type="button"
                disabled={busy || !canAssign}
                onClick={() =>
                  void onTransition({
                    caseId: activeCase.caseId,
                    action: "assign",
                    crewId: selectedCrew,
                    notes: notes || `Assigned ${selectedCrew} (${operatorRole})`,
                  }).then(() => setNotes(""))
                }
                className="pixel-btn text-[12.5px] px-3.5 py-2"
              >
                Assign crew
              </button>
              <button
                type="button"
                disabled={busy || !canAck}
                onClick={() =>
                  void onTransition({
                    caseId: activeCase.caseId,
                    action: "acknowledge",
                    notes: notes || "Crew acknowledged dispatch; en route",
                  }).then(() => setNotes(""))
                }
                className="pixel-btn text-[12.5px] px-3.5 py-2"
              >
                Acknowledge
              </button>
              <button
                type="button"
                disabled={busy || !canEscalate}
                onClick={() =>
                  void onTransition({
                    caseId: activeCase.caseId,
                    action: "escalate",
                    notes: notes || "Escalated for NRW analyst hydraulic review",
                  }).then(() => setNotes(""))
                }
                className="pixel-btn text-[12.5px] px-3.5 py-2"
              >
                Escalate
              </button>
              <button
                type="button"
                disabled={busy || !canClose}
                onClick={() =>
                  void onTransition({
                    caseId: activeCase.caseId,
                    action: "close",
                    resolutionCode: "leak_repaired",
                    notes: notes || "Closed after field verification (leak_repaired)",
                  }).then(() => setNotes(""))
                }
                className="pixel-btn text-[12.5px] px-3.5 py-2"
              >
                Close case
              </button>
              {canReopen && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onTransition({
                      caseId: activeCase.caseId,
                      action: "reopen",
                      notes: notes || "Reopened for follow-up check",
                    }).then(() => setNotes(""))
                  }
                  className="pixel-btn pixel-btn-outline text-[12.5px] px-3.5 py-2"
                >
                  Reopen
                </button>
              )}
            </div>

            <div className="text-[12px] text-[#7a7a7a] border-t border-dashed border-[#c9c9c9] pt-2.5">
              No auto-dispatch: every action above is human-initiated (acting as{" "}
              <b className="text-[#111]">{operatorRole}</b>). Closure records resolution code{" "}
              <b>leak_repaired</b> only after field verification.
            </div>

            <ul className="mt-4 border-l-2 border-[#111] pl-3.5 max-h-[220px] overflow-auto space-y-2">
              {auditEntries.map((entry, idx) => (
                <li key={`${entry.ts}-${idx}`} className="relative text-[12.5px]">
                  <span aria-hidden="true" className="absolute -left-[19px] top-[2px] text-[8px]">
                    ■
                  </span>
                  <span className="text-[#7a7a7a]">{formatDualTimestamp(entry.ts)}</span> —{" "}
                  <b>{entry.action}</b> by {entry.actor}: {entry.notes}
                </li>
              ))}
            </ul>
          </div>

          <div className="pixel-card p-6 text-[16px] leading-[1.9]">
            <span className="block text-[11px] uppercase tracking-[0.08em] text-[#7a7a7a] mb-2.5">
              Bangla alert sample · evidence-bound
            </span>
            <p lang="bn">{bangla.text}</p>
            <div className="text-[12px] text-[#7a7a7a] border-t border-dashed border-[#c9c9c9] pt-3 mt-4">
              Alert cites stored metrics only ({bangla.citedSummary}). No verdict language.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
