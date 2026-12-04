# Responsible Design & Human-Review Boundaries

## 1. Human-Owned Decision Boundaries

- **Zero Auto-Dispatch:** Every assignment, acknowledgement, escalation, and closure requires an explicit human action recorded in `case_audit` with actor identity, role, UTC/BDT timestamp, and reason.
- **No Punitive or Physical Automation:** JalGuard never adjusts customer billing, disconnects supply, or operates network valves.
- **Advisory Language Policy:** All UI copy, Bangla alerts, and API payloads use non-accusatory phrasing (`suspected loss`, `needs verification`, `unusual pattern`). `illegal_connection_review` is treated strictly as a work-order review category, never a finding or proof.

## 2. Honest Uncertainty & False-Positive Documentation

- **Billing Artifacts (`Scenario A`, `11-30 DMA-DHN-003`):** Batch meter read adjustments raise `metered_consumption_kl` without moving `inflow_kl`, driving apparent loss negative. Naive loss rankers misclassify this as a major leak; R1 + Fusion downgrade confidence to `0.15` and recommend `meter_audit` verification.
- **Demand Surges (`11-29 DMA-MDP-007`, `Scenario D`):** Hot-weather demand increases both metered consumption and inflow together while night flow stays steady. In `Scenario D`, R1 keeps `physical_loss_uplift` and `heat_demand_surge` active simultaneously rather than flipping labels.
- **Viral Report Bursts (`Scenario B`):** Repeated social posts do not override flat SCADA telemetry. Fusion caps confidence (`0.41`), exposes both raw (`10`) and deduplicated (`6`) counts, and emits `review_required`.
- **Stale / Offline Telemetry (`Scenario C`):** Stale feeds freeze rank at the last valid observation timestamp (`14:32Z`); offline feeds surface explicit role gaps and enforce `review_required`.
- **Evidence-Bound Alerts:** Bangla alerts interpolate only stored case/metric fields from the active DMA snapshot.
