#!/usr/bin/env node
/**
 * JalGuard presentation builder — mono editorial deck, 13.33 × 7.5", native shapes only.
 *
 *   NODE_PATH="$(npm root -g)" node scripts/build-presentation.cjs
 *
 * Palette is the product's own: paper #F2F2F2, ink #111111, one signal accent
 * #B3261E used only on the number that matters. Titles in Courier New, body in
 * Arial — the deck reads like an operations log, not a marketing brochure.
 */
const pptxgen = require("pptxgenjs");

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "Team NSUCEC";
pres.title = "JALGUARD — Water Loss Command Platform";
pres.subject = "NeuraHack 2026 Final";

const W = 13.33, H = 7.5, M = 0.7;
const BG = "F2F2F2", DARK = "101010", INK = "111111", MUTED = "6B6B6B",
      LINE = "CFCFCF", ACCENT = "B3261E", WHITE = "FFFFFF";
const TITLE = "Courier New", BODY = "Arial", MONO = "Courier New";

const addText = (slide, text, o) => slide.addText(text, { fontFace: BODY, color: INK, margin: 0, ...o });
const addMono = (slide, text, o) => slide.addText(text, { fontFace: MONO, color: INK, margin: 0, ...o });
const rule = (slide, x, y, w, color = LINE) =>
  slide.addShape(pres.shapes.LINE, { x, y, w, h: 0, line: { color, width: 0.75 } });

/** Signature motif: a pixel water-drop, drawn with squares (no images). */
const DROP = [
  "0001000",
  "0011100",
  "0111110",
  "1111111",
  "1111111",
  "1101011",
  "1111111",
  "0111110",
  "0011100",
  "0001000",
];
function pixelDrop(slide, x, y, size, color = INK) {
  DROP.forEach((row, r) => {
    [...row].forEach((cell, c) => {
      if (cell !== "1") return;
      slide.addShape(pres.shapes.RECTANGLE, {
        x: x + c * size, y: y + r * size, w: size, h: size,
        fill: { color }, line: { color, width: 0 },
      });
    });
  });
}

const chip = (slide, x, y, w, label, opts = {}) => {
  slide.addShape(pres.shapes.RECTANGLE, {
    x, y, w, h: 0.32,
    fill: { color: opts.fill ?? WHITE },
    line: { color: opts.border ?? INK, width: opts.dashed ? 1.5 : 1, ...(opts.dashed ? { dashType: "dash" } : {}) },
  });
  addMono(slide, label, {
    x: x + 0.12, y: y + 0.06, w: w - 0.24, h: 0.2, fontSize: 10.5,
    color: opts.textColor ?? INK, bold: true, charSpacing: 0.5, valign: "middle",
  });
};

const notesFor = {
  1: "Open cold. No throat-clearing. 'This is JalGuard. It is a command platform for a water utility, and its one rule is that it never says leak before it says needs verification.'",
  2: "Put the audience inside the trap. Two numbers from the same city, same week: minus 129 kilolitres per day of 'apparent loss' that is a billing file landing, and plus 18.1 percent real night flow that is a pipe losing water. A naive monitor treats both as disasters; one sends a crew to dig up a healthy road.",
  3: "Trace one signal end-to-end. Ingest validates and quarantines. Five roles score. Fusion changes its mind under conflict. The queue ranks survivors. A human owns the case. Observability watches the whole thing.",
  4: "Every number here came out of the running system this afternoon. R1: robust z 9.43 and CUSUM 15.07. R2: an open pressure event and a 13-day-old work order. R3 collapsed three reports into two unique clusters. R4 respects tonight's crew cap — two acoustic jobs, no more. R5 is the trained model, deliberately fenced: plus or minus 0.08, capped at 0.79.",
  5: "Ten reports in eighteen minutes. The street is loud. SCADA says nothing. We deduplicate — ten raw, six unique — and we refuse to promote it. 0.41, review_required, verification-first. A crowd is a signal, not a verdict.",
  6: "This is the slide most platforms fail. Three DMAs, three honest confidences, one screen. GUL-014 is stale: the rank is frozen at 14:32, the last good sample. MDP-007 is offline: the hydraulic role is marked absent, and we say so. DHN-003 is live: 0.90. We would rather show the gap than invent a number.",
  7: "Three quieter traps. A billing batch that looks like a massive leak — classified artifact, 0.15, do not dig. A DMA with heat demand and a real leak at once — both causes, one narrative. A closed work order — owner preserved, audit appended, rank refreshed.",
  8: "The model is five features and six weights. Cross-validated: 0.9924 plus or minus 0.0071. Leave-one-DMA-out: 0.9927. Train-test gap: 0.0038, so no overfitting signal. Seven of seven organiser-labelled events correct, including three hard negatives. And its influence is bounded: it can nudge confidence, never create certainty.",
  9: "Proof, not promises. Forty-one of forty-one tests. Eighteen live conformance checks. k6 at 7,765 requests: p95 22 milliseconds after we fixed a real cache-stampede bug, zero errors. Six of six invalid rows quarantined. A clean clone runs the demo with no configuration at all.",
  10: "Safety is a feature list with teeth. No auto-dispatch. No billing changes, no valve control, no accusations — those are enforced by tests, not promises. Every case transition is a human action with an audit line. When a feed dies, the platform gets quieter, not louder.",
  11: "What it takes to run this for real: a true IWA water balance, minimum-night-flow discipline, pressure-leakage physics, billing reconciliation, and a labelled pilot. We wrote the gap down instead of hiding it — that is the roadmap.",
  12: "Close on the sentence, not the logo. 'Suspected loss. Needs verification. Human decides.' Then invite the judge to click Replay C — the honest one.",
};

function addSlide(num, dark = false) {
  const slide = pres.addSlide();
  slide.background = { color: dark ? DARK : BG };
  pixelDrop(slide, W - M - 0.56, 0.42, 0.08, dark ? LINE : INK);
  slide.addNotes(notesFor[num] ?? "");
  return slide;
}

/* ───────────────────────── 1 · COVER ───────────────────────── */
{
  const s = addSlide(1, true);
  pixelDrop(s, M, 1.05, 0.22, WHITE);
  addMono(s, "NEURAHACK 2026 · FINAL · TEAM NSUCEC", {
    x: M, y: 0.55, w: 8, h: 0.3, fontSize: 11, color: "BDBDBD", bold: true, charSpacing: 1.2,
  });
  addMono(s, "JALGUARD", {
    x: M, y: 2.35, w: W - 2 * M, h: 1.25, fontSize: 66, bold: true, color: WHITE,
  });
  addMono(s, "NRW COMMAND", {
    x: M, y: 3.55, w: W - 2 * M, h: 1.0, fontSize: 44, bold: true, color: LINE,
  });
  addText(s, "A water-loss command platform that says “needs verification” before it says “leak”.", {
    x: M, y: 4.85, w: 9.6, h: 0.7, fontSize: 17, color: "D8D8D8",
  });
  rule(s, M, 5.95, W - 2 * M, "3A3A3A");
  const stats = ["8 DMAs watched", "5 roles fused", "465 metrics", "0 auto-dispatch"];
  stats.forEach((label, i) => {
    addMono(s, label, {
      x: M + i * 3.05, y: 6.25, w: 2.9, h: 0.35, fontSize: 12.5, color: WHITE, bold: true,
    });
  });
  addMono(s, "github.com/shafin027/JALGUARD", {
    x: W - M - 4.1, y: 6.95, w: 4.1, h: 0.3, fontSize: 10.5, color: MUTED, align: "right",
  });
}

/* ───────────────────────── 2 · TWO LIES ───────────────────────── */
{
  const s = addSlide(2);
  addMono(s, "01 · THE PROBLEM", { x: M, y: 0.55, w: 6, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "Water loss tells two lies.\nOnly one of them is wet.", {
    x: M, y: 0.95, w: 11.5, h: 1.3, fontSize: 30, bold: true,
  });
  // Two numbers, side by side
  addMono(s, "−129 kL/day", { x: M, y: 2.55, w: 5.4, h: 1.1, fontSize: 48, bold: true, color: MUTED });
  addText(s, "“apparent loss” on 30 Nov — a billing batch landing.\nNobody should dig for this.", {
    x: M, y: 3.6, w: 5.2, h: 0.9, fontSize: 14.5, color: INK,
  });
  addMono(s, "billing_batch_artifact", { x: M, y: 4.62, w: 3.4, h: 0.28, fontSize: 11, color: MUTED });

  addMono(s, "+18.1 %", { x: 6.75, y: 2.55, w: 5.4, h: 1.1, fontSize: 56, bold: true, color: ACCENT });
  addText(s, "night flow above the 28-day baseline — a joint leak\nlosing water while the city sleeps.", {
    x: 6.75, y: 3.6, w: 5.6, h: 0.9, fontSize: 14.5, color: INK,
  });
  addMono(s, "MAD z 9.43 · CUSUM 15.07", { x: 6.75, y: 4.62, w: 4.2, h: 0.28, fontSize: 11, color: MUTED });

  rule(s, M, 5.25, W - 2 * M);
  addText(s, "A queue that cannot tell the two apart spends a crew-night and a road on paper.", {
    x: M, y: 5.45, w: 11.8, h: 0.6, fontSize: 17, italic: true, color: INK,
  });
  addMono(s, "Source: Data_Pack DMA-DHN-003 (11-30) and DMA-GUL-014 (12-01), as replayed by the platform.", {
    x: M, y: 6.85, w: 11.5, h: 0.28, fontSize: 10, color: MUTED,
  });
}

/* ───────────────────────── 3 · PIPELINE ───────────────────────── */
{
  const s = addSlide(3);
  addMono(s, "02 · THE PLATFORM", { x: M, y: 0.55, w: 6, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "One signal path. Five opinions. One honest confidence.", {
    x: M, y: 0.92, w: 12, h: 0.7, fontSize: 26, bold: true,
  });

  const stages = [
    { t: "SOURCES", d: "SCADA metrics · citizen reports (BN/EN)\nwork orders · pressure events" },
    { t: "INGEST", d: "Zod schema · quirk normalisation\n6/6 invalid rows quarantined" },
    { t: "5 ROLES", d: "temporal · hydraulic · NLP\nranker · trained model" },
    { t: "FUSION", d: "agreement ↑ · conflict →\nverification-first" },
    { t: "QUEUE", d: "8 DMAs · EV/IM/SLA/CR\nconfidence + caveats" },
    { t: "CASE", d: "human assign → act → close\nimmutable audit" },
  ];
  const boxW = 1.78, gap = 0.2, y = 2.1, h = 1.55;
  stages.forEach((st, i) => {
    const x = M + i * (boxW + gap);
    s.addShape(pres.shapes.RECTANGLE, {
      x, y, w: boxW, h, fill: { color: WHITE }, line: { color: INK, width: 1 },
    });
    addMono(s, st.t, { x: x + 0.12, y: y + 0.12, w: boxW - 0.24, h: 0.28, fontSize: 12, bold: true });
    addText(s, st.d, { x: x + 0.12, y: y + 0.5, w: boxW - 0.24, h: 0.95, fontSize: 10.5, color: INK });
    if (i < stages.length - 1) {
      addMono(s, "→", { x: x + boxW + 0.01, y: y + 0.55, w: gap - 0.02, h: 0.35, fontSize: 16, bold: true, align: "center" });
    }
  });

  // Observability rail
  rule(s, M, 4.35, W - 2 * M);
  addMono(s, "OBSERVABILITY", { x: M, y: 4.55, w: 2.2, h: 0.3, fontSize: 11, bold: true, color: MUTED });
  addText(s, "/api/health · /api/metrics (Prometheus) · pino JSON events · Grafana dashboard (provisioned)", {
    x: M + 2.2, y: 4.52, w: W - M - 2.2 - M, h: 0.35, fontSize: 12.5, color: INK,
  });

  addText(s, "Every stage is inspectable: the queue row carries its role trace, the case carries its audit,\nthe ingest log carries every rejected row with a reason.", {
    x: M, y: 5.35, w: 11.5, h: 0.8, fontSize: 14.5, color: MUTED,
  });
  addMono(s, "Sources: src/app/api/*, src/server/intel/*, src/components/*", {
    x: M, y: 6.85, w: 11, h: 0.28, fontSize: 10, color: MUTED,
  });
}

/* ───────────────────────── 4 · ROLES ───────────────────────── */
{
  const s = addSlide(4);
  addMono(s, "03 · INTELLIGENCE", { x: M, y: 0.55, w: 6, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "Five roles, live numbers from the running queue", {
    x: M, y: 0.92, w: 9.5, h: 0.7, fontSize: 26, bold: true,
  });

  const rows = [
    ["R1", "Temporal / NRW Sentinel", "NF +18.1% · MAD z 9.43 · CUSUM 15.07", "finds the shape of an onset"],
    ["R2", "Hydraulic / Stress", "PE-4401 open · WO-8831 13d / SLA 36h", "knows the field, not just the pipe"],
    ["R3", "Citizen Signal NLP", "3 reports → 2 unique · BN/EN/Banglish", "hears the street, discounts the echo"],
    ["R4", "Impact & Constraint Ranker", "CREW-N1 2/2 tonight · clinic 147 m", "decides what a crew can actually do"],
    ["R5", "Trained ML Scorer", "P(leak)=1.00 · ±0.08 · cap 0.79", "a second opinion, never a verdict"],
  ];
  rows.forEach((r, i) => {
    const y = 1.85 + i * 0.78;
    addMono(s, r[0], { x: M, y: y + 0.06, w: 0.6, h: 0.3, fontSize: 15, bold: true, color: i === 4 ? ACCENT : INK });
    addText(s, r[1], { x: M + 0.7, y: y, w: 3.6, h: 0.35, fontSize: 15, bold: true });
    addMono(s, r[2], { x: M + 4.35, y: y + 0.04, w: 4.9, h: 0.3, fontSize: 11, color: INK });
    addText(s, r[3], { x: M + 9.4, y: y + 0.02, w: 2.6, h: 0.35, fontSize: 11.5, italic: true, color: MUTED });
    rule(s, M, y + 0.55, W - 2 * M);
  });

  s.addChart(pres.charts.BAR, [{
    name: "Role contribution (GUL-014)",
    labels: ["R1", "R2", "R3", "R4", "R5"],
    values: [0.70, 0.72, 0.55, 0.76, 1.0],
  }], {
    x: M + 0.2, y: 5.85, w: 6.2, h: 1.3,
    barDir: "bar", showLegend: false, showValue: true,
    dataLabelPosition: "outEnd", dataLabelColor: INK, dataLabelFontFace: MONO, dataLabelFontSize: 9,
    chartColors: [INK, INK, INK, INK, ACCENT], varyColors: true,
    catAxisLabelColor: MUTED, catAxisLabelFontFace: MONO, catAxisLabelFontSize: 9,
    valAxisMinVal: 0, valAxisMaxVal: 1.1, valAxisLabelColor: MUTED, valAxisLabelFontFace: MONO, valAxisLabelFontSize: 8,
    valGridLine: { color: "E2E2E2", size: 0.5 }, catGridLine: { style: "none" },
    chartArea: { fill: { color: BG } }, border: { pt: 0, color: BG },
  });
  addMono(s, "role strength on the live queue row", { x: M + 0.2, y: 5.55, w: 5, h: 0.25, fontSize: 10, color: MUTED });
  addText(s, "Fusion does not average opinions.\nConflict lowers confidence and asks for a human.", {
    x: 7.4, y: 6.05, w: 5.2, h: 0.9, fontSize: 15, bold: true,
  });
}

/* ───────────────────────── 5 · SCENARIO B ───────────────────────── */
{
  const s = addSlide(5);
  addMono(s, "04 · SCENARIO B — REPORT FLOOD", { x: M, y: 0.55, w: 8, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addMono(s, "10 → 6", { x: M, y: 0.9, w: 8, h: 1.8, fontSize: 96, bold: true, color: INK });
  addText(s, "reports in 18 minutes.\nDuplicate clusters after dedup.", {
    x: M, y: 2.75, w: 7.2, h: 0.85, fontSize: 18, color: INK,
  });
  addText(s, "SCADA stayed flat the whole time.", {
    x: M, y: 3.62, w: 7.0, h: 0.4, fontSize: 16, bold: true, color: MUTED,
  });
  chip(s, M, 4.35, 1.85, "review_required", { fill: WHITE, dashed: true });
  chip(s, M + 2.0, 4.35, 1.65, "conf 0.41", { fill: INK, textColor: WHITE });
  chip(s, M + 3.8, 4.35, 2.2, "verification-first", { fill: WHITE });
  addText(s, "“A crowd is a signal, not a verdict.”", {
    x: M, y: 5.35, w: 8.2, h: 0.6, fontSize: 22, italic: true, color: INK,
  });

  // Right column: the three-step response
  const right = [
    ["1", "DEDUP", "RPT-B-0001…0010 → 6 unique clusters\n(BN + EN merged by lexicon)"],
    ["2", "RESOLVE", "3 reports without dma_id_hint\nmatched by landmark gazetteer"],
    ["3", "REFUSE TO ESCALATE", "no night-flow corroboration →\nkeep 0.41, ask for a human"],
  ];
  right.forEach((item, i) => {
    const y = 1.0 + i * 1.75;
    addMono(s, item[0], { x: 8.0, y: y, w: 0.5, h: 0.4, fontSize: 20, bold: true, color: MUTED });
    addMono(s, item[1], { x: 8.55, y: y + 0.02, w: 4.0, h: 0.3, fontSize: 13, bold: true, charSpacing: 0.8 });
    addText(s, item[2], { x: 8.55, y: y + 0.36, w: 4.2, h: 0.75, fontSize: 12, color: INK });
    if (i < right.length - 1) rule(s, 8.0, y + 1.35, 4.0);
  });
  addMono(s, "Live: replay B in the console →", { x: M, y: 6.8, w: 6, h: 0.28, fontSize: 10, color: MUTED });
}

/* ───────────────────────── 6 · SCENARIO C ───────────────────────── */
{
  const s = addSlide(6);
  addMono(s, "05 · SCENARIO C — STALE PRESSURE", { x: M, y: 0.55, w: 8, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "Three DMAs. Three honest confidences. One screen.", {
    x: M, y: 0.92, w: 12, h: 0.7, fontSize: 26, bold: true,
  });
  const cols = [
    { dma: "DMA-GUL-014", state: "STALE", detail: "rank frozen 14:32Z\nlast good sample kept", conf: "0.56", note: "MED ↓" },
    { dma: "DMA-MDP-007", state: "OFFLINE", detail: "hydraulic role absent\nrole gap surfaced", conf: "0.42", note: "review_required" },
    { dma: "DMA-DHN-003", state: "LIVE", detail: "full five-role fusion\nnormal monitoring", conf: "0.90", note: "HIGH" },
  ];
  cols.forEach((c, i) => {
    const x = M + i * 4.02;
    s.addShape(pres.shapes.RECTANGLE, {
      x, y: 1.95, w: 3.8, h: 2.85, fill: { color: WHITE }, line: { color: INK, width: 1 },
    });
    addMono(s, c.state, { x: x + 0.2, y: 2.1, w: 2.0, h: 0.3, fontSize: 11, bold: true, color: i === 1 ? ACCENT : INK, charSpacing: 1 });
    addMono(s, c.dma, { x: x + 0.2, y: 2.45, w: 3.4, h: 0.3, fontSize: 13, bold: true });
    addMono(s, c.conf, { x: x + 0.2, y: 2.9, w: 3.4, h: 0.85, fontSize: 44, bold: true, color: i === 2 ? INK : ACCENT });
    addMono(s, c.note, { x: x + 0.2, y: 3.72, w: 3.4, h: 0.25, fontSize: 10.5, color: MUTED, bold: true });
    addText(s, c.detail, { x: x + 0.2, y: 4.0, w: 3.4, h: 0.6, fontSize: 11.5, color: INK });
  });
  addText(s, "“We would rather show the gap than invent a number.”", {
    x: M, y: 5.35, w: 11.5, h: 0.6, fontSize: 22, italic: true,
  });
  addText(s, "Stale feeds freeze rank and lower confidence. Offline sensors remove a role and say which one.\nNo degraded DMA ever shows HIGH certainty — a conformance check enforces it.", {
    x: M, y: 6.05, w: 11.7, h: 0.75, fontSize: 12.5, color: MUTED,
  });
}

/* ───────────────────────── 7 · QUIET TRAPS ───────────────────────── */
{
  const s = addSlide(7);
  addMono(s, "06 · THE QUIET TRAPS", { x: M, y: 0.55, w: 6, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "A, D, E — the cases a threshold cannot survive", {
    x: M, y: 0.92, w: 11.5, h: 0.7, fontSize: 26, bold: true,
  });
  const cards = [
    {
      tag: "A · BILLING SPIKE", big: "0.15", line1: "metered +37 %, inflow flat,",
      line2: "night flow flat → artifact.", line3: "“Not a leak. Do not dig.”",
    },
    {
      tag: "D · COMBINED STRESS", big: "2", line1: "leak + heat surge in one DMA.",
      line2: "both causes, one narrative:", line3: "physical_loss_uplift + heat_demand_surge",
    },
    {
      tag: "E · CASE CLOSURE", big: "1", line1: "owner preserved after merge,",
      line2: "closure audited, rank refreshed.", line3: "leak_repaired · 20:15Z",
    },
  ];
  cards.forEach((c, i) => {
    const x = M + i * 4.05;
    addMono(s, c.tag, { x, y: 1.95, w: 3.7, h: 0.3, fontSize: 10.5, bold: true, color: MUTED, charSpacing: 0.8 });
    addMono(s, c.big, { x, y: 2.3, w: 1.6, h: 0.9, fontSize: 40, bold: true, color: i === 0 ? ACCENT : INK });
    addText(s, c.line1, { x, y: 3.25, w: 3.75, h: 0.4, fontSize: 12.5 });
    addText(s, c.line2, { x, y: 3.62, w: 3.75, h: 0.4, fontSize: 12.5 });
    addMono(s, c.line3, { x, y: 4.05, w: 3.75, h: 0.55, fontSize: 10, color: MUTED });
  });
  rule(s, M, 5.0, W - 2 * M);
  addText(s, "The engine answers with a pattern, a confidence and a next step — never with a verdict.", {
    x: M, y: 5.2, w: 11.5, h: 0.5, fontSize: 16, bold: true,
  });
}

/* ───────────────────────── 8 · MODEL ───────────────────────── */
{
  const s = addSlide(8);
  addMono(s, "07 · THE MODEL", { x: M, y: 0.55, w: 6, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "Five features. Six weights. A muzzle.", {
    x: M, y: 0.92, w: 10, h: 0.7, fontSize: 26, bold: true,
  });

  const tRows = [
    [{ text: "Feature", options: { bold: true, color: WHITE, fill: { color: INK }, fontFace: MONO, fontSize: 11 } },
     { text: "Weight", options: { bold: true, color: WHITE, fill: { color: INK }, fontFace: MONO, fontSize: 11, align: "right" } }],
    ["nfUpliftPct", "+2.13"],
    ["madZ", "+1.45"],
    ["cusum", "+0.98"],
    ["lossWideningPct", "+2.11"],
    ["meteredUpliftPct", "−0.30"],
    ["bias", "−1.54"],
  ].map((row) =>
    Array.isArray(row)
      ? row
      : [
          { text: row[0], options: { fontFace: MONO, fontSize: 11 } },
          { text: row[1], options: { fontFace: MONO, fontSize: 11, align: "right", bold: true } },
        ],
  );
  s.addTable(tRows, {
    x: M, y: 1.9, w: 4.1, h: 2.9,
    border: { pt: 0.75, color: LINE }, fill: { color: WHITE },
    colW: [2.7, 1.4], rowH: 0.38, margin: 0.06, valign: "middle",
  });

  const stats = [
    ["0.9924", "5-fold CV accuracy\n(± 0.0071)"],
    ["0.9927", "leave-one-DMA-out\n(± 0.0145)"],
    ["0.0038", "train–test gap\n(no overfit signal)"],
    ["7/7", "organiser-labelled\nevents correct"],
  ];
  stats.forEach((st, i) => {
    const x = 5.3 + (i % 2) * 3.75;
    const y = 1.95 + Math.floor(i / 2) * 1.55;
    addMono(s, st[0], { x, y, w: 3.4, h: 0.75, fontSize: 34, bold: true, color: i === 3 ? ACCENT : INK });
    addText(s, st[1], { x, y: y + 0.72, w: 3.4, h: 0.6, fontSize: 11, color: MUTED });
  });

  s.addShape(pres.shapes.RECTANGLE, {
    x: 5.3, y: 5.15, w: 6.9, h: 1.05, fill: { color: WHITE }, line: { color: INK, width: 1 },
  });
  addMono(s, "INFLUENCE: ±0.08 confidence · physical-leak patterns only · hard cap 0.79", {
    x: 5.5, y: 5.33, w: 6.6, h: 0.3, fontSize: 11.5, bold: true,
  });
  addText(s, "The model can raise suspicion. It cannot create certainty.", {
    x: 5.5, y: 5.66, w: 6.5, h: 0.35, fontSize: 13, italic: true, color: MUTED,
  });
  addMono(s, "Trained in TypeScript · seeded · reproducible: npm run train && npm run eval:ml", {
    x: M, y: 6.4, w: 11, h: 0.28, fontSize: 10, color: MUTED,
  });
}

/* ───────────────────────── 9 · PROOF WALL ───────────────────────── */
{
  const s = addSlide(9, true);
  addMono(s, "08 · EVIDENCE", { x: M, y: 0.55, w: 6, h: 0.3, fontSize: 11, color: "9A9A9A", bold: true, charSpacing: 1 });
  addText(s, "Proof, not promises.", {
    x: M, y: 0.9, w: 8, h: 0.75, fontSize: 30, bold: true, color: WHITE,
  });
  const wall = [
    ["41/41", "tests green\n(scenarios, guardrails, isolation)"],
    ["18", "live conformance\nchecks in the UI"],
    ["22 ms", "p95 under k6\n7,765 requests · 0 % errors"],
    ["6/6", "invalid rows\nquarantined + logged"],
    ["448", "generated history rows\nlabelled, originals untouched"],
    ["0", "auto-dispatches\nhumans own every action"],
  ];
  wall.forEach((item, i) => {
    const x = M + (i % 3) * 4.0;
    const y = 1.95 + Math.floor(i / 3) * 2.15;
    addMono(s, item[0], { x, y, w: 3.6, h: 0.9, fontSize: 42, bold: true, color: i === 2 ? WHITE : LINE });
    addText(s, item[1], { x, y: y + 0.85, w: 3.6, h: 0.7, fontSize: 11.5, color: "BDBDBD" });
  });
  addMono(s, "Sources: npm run verify · k6 tests/load/queue.js · /api/metrics · docs/LOAD_TEST.md", {
    x: M, y: 6.85, w: 11.5, h: 0.28, fontSize: 10, color: MUTED,
  });
}

/* ───────────────────────── 10 · SAFE BY DESIGN ───────────────────────── */
{
  const s = addSlide(10);
  addMono(s, "09 · SAFETY", { x: M, y: 0.55, w: 6, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "The “must not” list is a feature list.", {
    x: M, y: 0.92, w: 11, h: 0.7, fontSize: 26, bold: true,
  });

  addMono(s, "NEVER", { x: M, y: 1.95, w: 2, h: 0.3, fontSize: 11, bold: true, color: ACCENT, charSpacing: 1 });
  const never = [
    "prove illegal connection use",
    "change billing or shut service",
    "control valves automatically",
    "auto-dispatch a crew",
    "show HIGH confidence on stale data",
  ];
  never.forEach((item, i) => {
    addText(s, "—  " + item, { x: M, y: 2.35 + i * 0.62, w: 5.6, h: 0.4, fontSize: 14.5 });
  });

  addMono(s, "INSTEAD", { x: 6.75, y: 1.95, w: 2, h: 0.3, fontSize: 11, bold: true, color: INK, charSpacing: 1 });
  const instead = [
    "review category only, human decides",
    "advisory queue; operator acts",
    "acoustic verification before excavation",
    "assign → acknowledge → close, audited",
    "freeze rank, lower confidence, say why",
  ];
  instead.forEach((item, i) => {
    addText(s, "—  " + item, { x: 6.75, y: 2.35 + i * 0.62, w: 5.9, h: 0.4, fontSize: 14.5 });
  });
  rule(s, M, 5.65, W - 2 * M);
  addText(s, "Every guardrail above is enforced by a test, not a promise — including a wording scan across\nevery UI file and every scenario output.", {
    x: M, y: 5.85, w: 11.8, h: 0.7, fontSize: 13, italic: true, color: MUTED,
  });
}

/* ───────────────────────── 11 · REAL WORLD ───────────────────────── */
{
  const s = addSlide(11);
  addMono(s, "10 · WHAT IT TAKES FOR REAL", { x: M, y: 0.55, w: 7, h: 0.3, fontSize: 11, color: MUTED, bold: true, charSpacing: 1 });
  addText(s, "A prototype is a promise with a receipt.\nA pilot is the receipt.", {
    x: M, y: 0.92, w: 11, h: 1.25, fontSize: 25, bold: true,
  });
  const ladder = [
    ["01", "WATER BALANCE", "true IWA real vs apparent loss,\nunbilled authorised consumption"],
    ["02", "MNF DISCIPLINE", "night-flow baselines, pressure–leakage\n(FAVAD), legitimate night use"],
    ["03", "BILLING RECONCILIATION", "CIS batch validation at the source —\nkill the artifact class, not the alert"],
    ["04", "LABELLED PILOT", "hundreds of incidents, precision/recall\nper pattern, calibration, drift"],
  ];
  ladder.forEach((step, i) => {
    const y = 2.35 + i * 1.02;
    addMono(s, step[0], { x: M, y: y + 0.02, w: 0.7, h: 0.35, fontSize: 14, bold: true, color: ACCENT });
    addMono(s, step[1], { x: M + 0.8, y: y, w: 3.7, h: 0.33, fontSize: 12, bold: true, charSpacing: 0.7 });
    addText(s, step[2], { x: M + 4.6, y: y - 0.03, w: 7.2, h: 0.75, fontSize: 12, color: INK });
    if (i < 3) rule(s, M, y + 0.85, W - 2 * M);
  });
  addText(s, "docs/REAL_WORLD.md states each gap explicitly — including what the synthetic data cannot prove.", {
    x: M, y: 6.7, w: 11.6, h: 0.35, fontSize: 11, italic: true, color: MUTED,
  });
}

/* ───────────────────────── 12 · CLOSE ───────────────────────── */
{
  const s = addSlide(12, true);
  pixelDrop(s, M, 1.35, 0.2, WHITE);
  addMono(s, "SUSPECTED LOSS. NEEDS VERIFICATION. HUMAN DECIDES.", {
    x: M, y: 2.85, w: W - 2 * M, h: 1.9, fontSize: 34, bold: true, color: WHITE,
  });
  rule(s, M, 4.9, W - 2 * M, "3A3A3A");
  const trio = [
    ["WHAT IT IS", "an advisory NRW command surface"],
    ["WHAT IT PROVES", "fusion, honesty, auditability, speed"],
    ["WHAT'S NEXT", "a real pilot on labelled utility data"],
  ];
  trio.forEach((item, i) => {
    addMono(s, item[0], { x: M + i * 4.0, y: 5.15, w: 3.8, h: 0.3, fontSize: 10.5, bold: true, color: "9A9A9A", charSpacing: 0.8 });
    addText(s, item[1], { x: M + i * 4.0, y: 5.48, w: 3.8, h: 0.6, fontSize: 12.5, color: "D8D8D8" });
  });
  addMono(s, "github.com/shafin027/JALGUARD", {
    x: M, y: 6.55, w: 7, h: 0.3, fontSize: 11, color: WHITE, bold: true,
  });
  addMono(s, "NeuraHack 2026 Final · Team NSUCEC", {
    x: W - M - 4.6, y: 6.55, w: 4.6, h: 0.3, fontSize: 10.5, color: MUTED, align: "right",
  });
}

pres.writeFile({ fileName: "JalGuard_Presentation.pptx" }).then(() => {
  console.log("wrote JalGuard_Presentation.pptx");
}).catch((e) => {
  console.error(e);
  process.exit(1);
});
