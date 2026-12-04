"use client";

import { useState } from "react";
import type { OperatorRole, PlatformBundle, ScenarioId } from "@/lib/types";
import type { BackendMode } from "@/server/store/repository";
import { CaseWorkflow } from "./CaseWorkflow";
import { CommandQueue } from "./CommandQueue";
import { DmaSignalsBoard } from "./DmaSignalsBoard";
import { FusionPolicyPanel } from "./FusionPolicyPanel";
import { HeaderBar } from "./HeaderBar";
import { HeroSentinel } from "./HeroSentinel";
import { RunbookPanel } from "./RunbookPanel";
import { AccuracyPanel } from "./AccuracyPanel";

interface JalGuardConsoleProps {
  initialBundle: PlatformBundle;
  initialBackendMode: BackendMode;
  initialDegradedReason: string | null;
}

export function JalGuardConsole({
  initialBundle,
  initialBackendMode,
  initialDegradedReason,
}: JalGuardConsoleProps) {
  const [bundle, setBundle] = useState<PlatformBundle>(initialBundle);
  const [backendMode, setBackendMode] = useState<BackendMode>(initialBackendMode);
  const [degradedReason, setDegradedReason] = useState<string | null>(initialDegradedReason);
  const [operatorRole, setOperatorRole] = useState<OperatorRole>("coordinator");
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    initialBundle.cases[0]?.caseId ?? "CASE-2025-1201-GUL-014",
  );
  const [busy, setBusy] = useState(false);

  const handleReplay = async (scenario: ScenarioId | "reset") => {
    setBusy(true);
    try {
      const res = await fetch("/api/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<PlatformBundle> & {
        backendMode?: BackendMode;
        degradedReason?: string | null;
      };
      setBundle((prev) => ({
        ...prev,
        systemState: data.systemState ?? prev.systemState,
        queue: data.queue ?? prev.queue,
        fusionLog: data.fusionLog ?? prev.fusionLog,
        reports: data.reports ?? prev.reports,
        workOrders: data.workOrders ?? prev.workOrders,
        cases: data.cases ?? prev.cases,
        caseAudit: data.caseAudit ?? prev.caseAudit,
        ingestRejects: data.ingestRejects ?? prev.ingestRejects,
      }));
      if (data.backendMode) setBackendMode(data.backendMode);
      if (data.degradedReason !== undefined) setDegradedReason(data.degradedReason);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleResilience = async (patch: {
    modelDisabled?: boolean;
    simulateDbOutage?: boolean;
  }) => {
    setBusy(true);
    try {
      const res = await fetch("/api/resilience", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<PlatformBundle> & {
        backendMode?: BackendMode;
        degradedReason?: string | null;
      };
      setBundle((prev) => ({
        ...prev,
        systemState: data.systemState ?? prev.systemState,
        queue: data.queue ?? prev.queue,
        fusionLog: data.fusionLog ?? prev.fusionLog,
      }));
      if (data.backendMode) setBackendMode(data.backendMode);
      if (data.degradedReason !== undefined) setDegradedReason(data.degradedReason);
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (params: {
    caseId: string;
    action: "assign" | "acknowledge" | "escalate" | "close" | "reopen";
    crewId?: string;
    notes?: string;
    resolutionCode?:
      "leak_repaired" | "false_positive_billing" | "demand_surge_cleared" | "no_fault_found";
  }) => {
    setBusy(true);
    try {
      const actorName =
        operatorRole === "coordinator"
          ? "Control Room Coordinator"
          : operatorRole === "crew"
            ? (params.crewId ?? "CREW-N1")
            : "NRW Analyst";
      const res = await fetch(`/api/cases/${encodeURIComponent(params.caseId)}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: params.action,
          actorRole: operatorRole,
          actorName,
          crewId: params.crewId,
          notes: params.notes,
          resolutionCode: params.resolutionCode,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        cases?: PlatformBundle["cases"];
        caseAudit?: PlatformBundle["caseAudit"];
      };
      setBundle((prev) => ({
        ...prev,
        cases: data.cases ?? prev.cases,
        caseAudit: data.caseAudit ?? prev.caseAudit,
      }));
    } finally {
      setBusy(false);
    }
  };

  const handleRunInvalidIngest = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "invalid_sample" }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        allRejects?: PlatformBundle["ingestRejects"];
        queue?: PlatformBundle["queue"];
      };
      setBundle((prev) => ({
        ...prev,
        ingestRejects: data.allRejects ?? prev.ingestRejects,
        queue: data.queue ?? prev.queue,
      }));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectDmaCase = (dmaId: string) => {
    const match = bundle.cases.find((c) => c.dmaId === dmaId);
    if (match) {
      setSelectedCaseId(match.caseId);
    }
    const el = document.getElementById("case");
    el?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div id="top">
      <HeaderBar
        ingestStatus={bundle.systemState.globalIngestStatus}
        dmaCount={bundle.dmas.length}
        backendMode={backendMode}
        operatorRole={operatorRole}
        onChangeRole={setOperatorRole}
      />
      <main>
        <HeroSentinel
          dmaCount={bundle.dmas.length}
          rejectsCount={bundle.ingestRejects.length}
          generatedMetricsCount={bundle.metrics.filter((m) => m.generated).length}
          activeScenario={bundle.systemState.activeScenario}
          modelDisabled={bundle.systemState.modelDisabled}
        />
        <CommandQueue
          queue={bundle.queue}
          activeScenario={bundle.systemState.activeScenario}
          globalIngestStatus={bundle.systemState.globalIngestStatus}
          modelDisabled={bundle.systemState.modelDisabled}
          simulateDbOutage={bundle.systemState.simulateDbOutage}
          degradedReason={degradedReason}
          busy={busy}
          onReplay={handleReplay}
          onToggleModelKill={(next) => handleToggleResilience({ modelDisabled: next })}
          onToggleDbOutage={(next) => handleToggleResilience({ simulateDbOutage: next })}
          onSelectDmaCase={handleSelectDmaCase}
        />
        <CaseWorkflow
          cases={bundle.cases}
          caseAudit={bundle.caseAudit}
          crews={bundle.crews}
          queue={bundle.queue}
          selectedCaseId={selectedCaseId}
          operatorRole={operatorRole}
          busy={busy}
          onSelectCase={setSelectedCaseId}
          onTransition={handleTransition}
        />
        <FusionPolicyPanel fusionLog={bundle.fusionLog} />
        <DmaSignalsBoard
          dmas={bundle.dmas}
          queue={bundle.queue}
          criticalSites={bundle.criticalSites}
          boundaries={bundle.boundaries}
          reports={bundle.reports}
          ingestRejects={bundle.ingestRejects}
          busy={busy}
          onRunInvalidIngest={handleRunInvalidIngest}
        />
        <AccuracyPanel bundle={bundle} busy={busy} onReplay={handleReplay} />
        <RunbookPanel backendMode={backendMode} policyVersion={bundle.systemState.policyVersion} />
      </main>
    </div>
  );
}
