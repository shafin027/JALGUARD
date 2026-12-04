# Real-World Water Loss: What Actually Solves It

This document separates what the prototype demonstrates from what a real utility needs before
JalGuard-style prioritisation can reduce non-revenue water (NRW) on a live network. It exists so
judges and operators can see that the gap between "works on the Data_Pack" and "works on Dhaka"
is understood, explicit and planned — not hidden behind demo numbers.

---

## 1. The water balance: two different problems, two different playbooks

NRW is not one number. The IWA water balance splits system input into authorised consumption
(billed + unbilled) and losses, and losses into **real** and **apparent**:

| Loss type                 | What it is                                                   | Typical causes                                                                      | What reduces it                                                                        |
| ------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Real (physical)**       | Water physically leaves the pipes before reaching a customer | Bursts, background leakage, service-connection leaks, reservoir leakage/overflow    | Pressure management, active leakage control, speed & quality of repairs, asset renewal |
| **Apparent (commercial)** | Water is delivered but not billed                            | Meter under-registration, systematic data-handling errors, unauthorised consumption | Meter testing/replacement, billing validation, revenue protection                      |

This distinction is the whole reason Scenario A exists: a `billing_batch` row that pushes metered
consumption above inflow produces a **negative** apparent loss. It looks like a huge anomaly to a
naive monitor and means "the billing file landed", not "a pipe burst". Treating it as leakage
sends crews to dig up healthy roads. Our engine classifies that signature as `billing_artifact`
and lowers confidence instead of escalating.

**What the prototype does:** models apparent loss as inflow − metered consumption, flags negative
loss / batch-flag rows as artifacts, and treats night-flow uplift plus widening loss as the
physical-loss signature.
**What production needs:** a true IWA water balance per DMA per month, with unbilled authorised
consumption estimated (municipal use, firefighting, flushing), and systematic data-handling
errors reconciled against the billing system before any loss figure is trusted.

---

## 2. Leakage detection in the real world

### 2.1 Measurement foundation

Everything downstream is only as good as the flow data. Real deployments need:

- **District metering** — a bulk meter on every DMA inlet/outlet, sized for low-flow accuracy,
  calibrated on a schedule, with 15-minute or hourly logging.
- **Telemetry contracts** — uptime expectations, gap handling, clock sync (UTC), and _quality
  codes_ carried end-to-end (good / estimated / stale / missing). Our `data_quality_flags`
  mirrors that discipline.
- **Minimum night flow (MNF) analysis** — the standard leakage proxy. Between roughly 02:00 and
  04:00 legitimate demand drops to near zero, so night flow minus estimated legitimate night use
  ≈ leakage. This is exactly the signal our R1 role models (`night_flow_kl_h` vs a 28-day
  baseline), and why Scenario C (stale feed) must freeze the rank rather than keep asserting.
- **Step testing and night-flow zoning** — isolating which sub-area carries the excess flow,
  before acoustic work.

### 2.2 Pressure matters

Leakage through an orifice is pressure-dependent (FAVAD: fixed-area + variable-area discharge;
the exponent is commonly ~0.5–1.5 depending on leak type). Consequences:

- Pressure reduction (PRVs, DMA inlet control) can cut leakage substantially **without finding a
  single leak** — the highest-leverage intervention in many networks.
- A pressure event is therefore not just "stress" to log; it changes expected leakage. Our R2
  role consumes pressure events and feed status, but does not yet model leakage–pressure
  sensitivity.

### 2.3 Pinpointing

Desktop prioritisation only decides **where to send crews**. Real pinpointing uses acoustic
loggers, noise correlators, ground microphones, step tests, and sometimes in-pipe or satellite
methods. The platform's job ends at "verify before excavation": an operator with an acoustic crew
confirms before anyone breaks ground. Our case flow encodes that: `suspected loss` → assign
acoustic crew → acknowledge → close with a resolution code.

### 2.4 Speed and quality of repair

Active leakage control performance is often split into **awareness → location → repair** time.
A leak found but repaired three weeks later still loses water. SLA-aware ranking (our R2/R4
factors) is the mechanism; in production it must read real work-order timestamps, crew travel
time and permit constraints.

---

## 3. Apparent losses deserve their own lane

- **Meter under-registration** is flow-dependent: mechanical meters typically under-read at low
  flows, so intermittent supply inflates apparent loss. A meter-replacement programme is often
  the cheapest NRW "win" — and is invisible if you only look at night flow.
- **Billing data quality**: batch uploads, estimated reads, tariff changes and back-billing create
  the exact artifact signature in Scenario A. Production systems reconcile these against the
  billing/CIS system instead of inferring from inflow alone.
- **Unauthorised consumption** is a real category, but a sensitive one. The problem statement
  forbids automating accusations, and rightly so: proving unauthorised use requires field
  verification and legal process. Our platform treats it only as a _review category_, never a
  verdict, and the wording guardrails are tested in CI.

---

## 4. Prioritisation economics

Crews are the bottleneck. The value of a queue item is roughly:

```
expected value ≈ P(real leak) × expected water saved × marginal value of water
               − crew cost − excavation risk − opportunity cost of the crew-hour
```

Real utilities formalise this as the **Economic Level of Leakage (ELL)** — the point where the
marginal cost of finding and fixing another leak exceeds the marginal value of the water saved.
Our ranker is a transparent proxy: evidence × impact × SLA urgency ÷ crew constraints. Production
would plug in real economics, not only plumbing heuristics.

**Equity matters too.** Pure "water saved per crew-hour" ranking will systematically deprioritise
low-pressure, low-income areas where measured leakage is smaller but service harm is larger. A
real deployment must expose that trade-off to a human, not bury it in a weight. Our critical-site
factor (clinics, schools, hospitals) is a first step, not a solution.

---

## 5. Systems a real deployment must integrate with

| System               | Purpose                                               | Our prototype                       |
| -------------------- | ----------------------------------------------------- | ----------------------------------- |
| SCADA / historian    | Bulk flows, pressures, reservoir levels               | CSV/JSON replay only                |
| Billing / CIS        | Metered consumption, batch artifacts, customer master | `dma_metrics` + artifact classifier |
| GIS / asset registry | Pipe material, diameter, age, DMA boundaries          | Centroids + 2 GeoJSON polygons      |
| Work management      | Work orders, crews, SLAs, repair outcomes             | In-memory work orders + case audit  |
| Customer channels    | Complaints (app, call centre, social, ward booth)     | CSV ingest with BN/EN/Banglish NLP  |
| Identity & audit     | Who did what, when, on which case                     | Case audit trail (roles simplified) |

Production also needs: idempotent ingestion across retries, backfill/replay, schema versioning
for telemetry, PII handling for customer complaints, role-based access, and retention policies.
Our case audit trail and rejection log are the seeds of that, not the finished article.

---

## 6. Institutional and human reality

- **Intermittent supply** is the dominant confounder in many South Asian cities: "no water" or
  "low pressure" complaints often reflect the supply schedule, not a leak. Our synthetic data
  assumes continuous supply; a real deployment must ingest supply schedules and distinguish
  "not my turn" from "pipe problem".
- **Complaint bias**: residents with no water at all cannot report low pressure; wealthier areas
  report more. Report volume is a signal, never proof — which is exactly why Scenario B forces
  verification-first with flat SCADA.
- **Alert fatigue** is the terminal failure mode of monitoring platforms. The review_required
  gate, deduplication and confidence caps exist so operators are asked to look only when the
  system is honestly unsure or the evidence is worth their attention.
- **Trust and process**: crews and unions need to own the workflow; supervisors need audit
  trails; regulators need defensible definitions (which water balance, which KPI).

---

## 7. KPIs a real utility will ask for

- **NRW %** — volume-based and value-based (they differ, often dramatically).
- **Real loss per connection per day** (l/conn/day) and **per km of mains** (m³/km/day) — size-
  normalised, so DMAs are comparable.
- **ILI (Infrastructure Leakage Index)** = current annual real losses / unavoidable annual real
  losses (UARL). Requires pipe length, connections and pressure — all present in a real asset
  register, only approximated here (`pipe_km_est`, `population_est`).
- **MNF trend per DMA** and **leak run-time** (awareness-to-repair in days).
- **Apparent-loss share** — meter error rate, billing exception rate.

The Data_Pack gives us a defensible subset (night flow, inflow, metered consumption, work-order
age). The platform reports those honestly and labels the rest as out of scope.

---

## 8. What the synthetic Data_Pack cannot prove

Honesty about limits is part of the deliverable:

1. **Two labelled holdout cases** (one positive, one negative) demonstrate the detector fires
   correctly on a controlled onset — that is a sanity check, not an accuracy estimate. Real
   evaluation needs hundreds of labelled incidents and precision/recall curves.
2. **Generated history is synthetic** (seeded, labelled `generated=true`) and has no real
   seasonality, pressure–leakage physics, or meter-error behaviour. It exists so baselines and
   CUSUM have something to consume, not to claim model quality.
3. **Polygons exist for 2 of 8 DMAs**; everything else uses centroids. A production map needs
   full GIS boundaries.
4. **Supply is assumed continuous** and night use is assumed small; both assumptions fail in
   intermittent networks.
5. **Crew, SLA and critical-site data are illustrative**, not from a real work-management system.

## 9. Roadmap from prototype to pilot

| Step | Change                                                                                  | Why                                                   |
| ---- | --------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1    | Replace CSV replay with a telemetry adapter (SCADA/historian API) + idempotent backfill | Real data is streaming, late and sometimes wrong      |
| 2    | Bill reconciliation job (CIS export vs metered volume per DMA)                          | Kills the billing-artifact class at the source        |
| 3    | Pressure–leakage sensitivity in R2 (FAVAD-style)                                        | Pressure is the cheapest leakage lever                |
| 4    | Full GIS import + pipe attributes                                                       | Impact scoring needs asset value, not only population |
| 5    | Labelled-incident evaluation (precision/recall per pattern)                             | Turn "sanity check" into measured accuracy            |
| 6    | Supply-schedule overlay for intermittent networks                                       | Remove the largest complaint confounder               |
| 7    | Role-based access + PII policy + retention                                              | Customer data is real data                            |

---

## References (standard texts — verify editions before quoting in the submission)

- AWWA **M36 — Water Audits and Loss Control Programs** (4th ed., 2016): water balance and
  performance indicators.
- IWA **Water Balance / "blueprint" methodology** (Lambert & Hirner, 2000): real vs apparent
  loss definitions used above.
- **FAVAD** leakage–pressure relationship (May, 1994) and subsequent pressure-management
  literature.
- **ILI** (Infrastructure Leakage Index) methodology (Lambert et al., 1999): real-loss
  benchmarking against UARL.

Operational specifics (crew sizes, SLA norms, tariff structure) are utility-specific and must
come from the utility itself.
