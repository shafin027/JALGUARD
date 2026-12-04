# JALGUARD — প্রজেক্ট প্রেজেন্টেশন স্ক্রিপ্ট, আর্কিটেকচার, মডেল ও জাজ Q&A গাইড (বাংলা)

**টিম:** NSUCEC · **ইভেন্ট:** NeuraHack 2026 Final  
**টেক স্ট্যাক:** Next.js 15 App Router · TypeScript (Strict) · Tailwind CSS v4 · Drizzle ORM · Supabase (PostgreSQL + HTTPS REST) · Vercel  

---

## ১. এক নজরে প্রজেক্ট (Elevator Pitch — ৩০ সেকেন্ড)

> **"আসসালামু আলাইকুম / হ্যালো বিচারকমণ্ডলী। আমাদের প্রজেক্টের নাম JALGUARD — ঢাকা WASA-র মতো মিউনিসিপ্যাল ওয়াটার ইউটিলিটির জন্য তৈরি একটি Advisory Water-Loss & Leak Prioritization Command Platform। সাধারণ সিস্টেম শুধু একটি থ্রেশহোল্ড দেখে অ্যালার্ম বাজায়, ফলে বিলিং স্পাইক বা ডুপ্লিকেট সোশ্যাল মিডিয়া রিপোর্টে ভুয়া অ্যালার্ট তৈরি হয়। JALGUARD ৫টি স্বতন্ত্র ইন্টেলিজেন্স রোল (R1–R5) এবং একটি Fusion Policy দিয়ে টেলিমেট্রি, প্রেসার, নাগরিকদের বাংলা/বাংলিশ/ইংরেজি অভিযোগ এবং ফিল্ড ক্রু ক্যাপাসিটি মিলিয়ে সিদ্ধান্ত দেয় — তবে কখনোই অটো-ডিসপ্যাচ বা চুরি/প্রতারণার অপবাদ দেয় না; প্রতিটি চূড়ান্ত সিদ্ধান্তে মানুষের (অপারেটরের) নিয়ন্ত্রণ বজায় রাখে।"**

---

## ২. ৩–৫ মিনিটের লাইভ ডেমো প্রেজেন্টেশন স্ক্রিপ্ট

### ধাপ ১: Baseline Command Queue (`t=0`)
- **স্ক্রিনে দেখান:** Command Queue, Active KPI কার্ড, ও ৪/৫-রোল Contribution।
- **কী বলবেন:**  
  *"এখানে ৮টি DMA দেখতে পাচ্ছেন। `DMA-GUL-014` #1 র‍্যাংকে আছে কারণ এর নাইট ফ্লো ১৮.২ থেকে ২১.৫ kL/h (+১৮.১%) বেড়েছে, ১টি ওপেন প্রেসার ইভেন্ট (`PE-4401`), ১৩ দিন ধরে ওপেন ওয়ার্ক অর্ডার (`WO-8831`, SLA ৩৬ ঘণ্টা), কাছে একটি ক্লিনিক (`SITE-001`) আছে এবং রাতের শিফটের `CREW-N1` ফ্রি আছে (২/২ ক্যাপাসিটির মধ্যে)। ডিসপ্যাচ করার আগে আমরা শুধু 'Acoustic verification — verify before excavation' সাজেস্ট করছি, সরাসরি খনন নয়।"*

### ধাপ ২: Scenario A — Billing Spike Trap (`POST /api/replay` -> `a`)
- **স্ক্রিনে দেখান:** `DMA-JTR-002` এর প্যাটার্ন `billing_artifact` ও লো কনফিডেন্স (`0.15`, `review_required = true`)।
- **কী বলবেন:**  
  *"Scenario A-তে `DMA-JTR-002`-এ মিটারড কনজাম্পশন হঠাৎ ৬১২ kL হয়ে গেছে, কিন্তু ইনফ্লো ৪৬২ kL — অর্থাৎ Apparent Loss নেগেটিভ এবং নাইট ফ্লো ফ্ল্যাট (১৪.১ kL/h)। আমাদের R1 Sentinel এটিকে লিক হিসেবে না ধরে `billing_artifact` হিসেবে চিহ্নিত করে এবং কনফিডেন্স ০.১৫-এ নামিয়ে মিটার অডিট রিভিউতে পাঠায়; ভুলেও কিউয়ের #1-এ তোলে না।"*

### ধাপ ৩: Scenario B — Multilingual Report Flood (`b`)
- **স্ক্রিনে দেখান:** `DMA-DHN-003` (`10 raw -> 6 unique`, `Verification-first`, `review_required = true`, `confidence = 0.41 <= 0.45`) এবং Citizen NLP Audit টেবিল।
- **কী বলবেন:**  
  *"Scenario B-তে ধানমন্ডি থেকে ১৮ মিনিটে ১০টি বাংলা, বাংলিশ ও মিক্সড ভাষার অভিযোগ আসে, যেগুলোর ইনকামিং ল্যাংগুয়েজ ট্যাগ ভুল ছিল এবং ৩টিতে কোনো DMA hint ছিল না। আমাদের R3 NLP ইঞ্জিন ভাষা নিজে শনাক্ত করে, ডুপ্লিকেট কমিয়ে ১০টিকে ৬টি ইউনিক ক্লাস্টারে আনে, ল্যান্ডমার্ক গেজেটিয়ার দিয়ে ম্যাপ করে (শুধু অস্পষ্ট 'Mirpur' রিভিউতে পাঠায়)। কিন্তু SCADA নাইট ফ্লো ফ্ল্যাট (১২.৪ kL/h) থাকায় Fusion ইঞ্জিন কনফিডেন্স ০.৪১-এ ক্যাপ করে 'Verification-first' ফ্ল্যাগ দেয়।"*

### ধাপ ৪: Scenario C — Stale & Offline Pressure Feed (`c`)
- **স্ক্রিনে দেখান:** Global `degraded` ব্যানার, `DMA-GUL-014` (`STALE`, `frozenAt`), `DMA-MDP-007` (`OFFLINE`, `ROLE_GAP`), `DMA-DHN-003` (`LIVE`)।
- **কী বলবেন:**  
  *"Scenario C-তে সেন্সর ফিড নষ্ট হলে সিস্টেম ক্র্যাশ করে না বা মিথ্যা হাই-কনফিডেন্স দেখায় না। `DMA-GUL-014` স্টেল হলে তার আসল অবজারভেশন টাইমস্ট্যাম্প (`obs_ts`) ও র‍্যাংক ফ্রিজ হয় (`HIGH` কনফিডেন্স নিষিদ্ধ), `DMA-MDP-007` অফলাইন হলে R2 ছাড়াই বাকি রোল দিয়ে ফিউজ করে স্পষ্টভাবে `ROLE_GAP` দেখায়, আর লাইভ `DMA-DHN-003` স্বাভাবিকভাবে চলতে থাকে।"*

### ধাপ ৫: Scenario D & E + Resilience Kill-Switch + Accuracy Panel (`d`, `e`, Kill-Switch)
- **স্ক্রিনে দেখান:**  
  1. `Scenario D`: `DMA-MDP-007`-এ একই সাথে `physical_loss_uplift` এবং `heat_demand_surge` দুটোই দেখাচ্ছে।  
  2. `Scenario E`: `WO-8831` ক্লোজ হওয়ার পর আসল `assignee_role` (`crew_lead_night`) অক্ষত আছে, অডিট লগ লেখা হয়েছে এবং `DMA-GUL-014` নর্মালাইজড হয়ে #1 থেকে নেমে গেছে।  
  3. **Model Kill-Switch & DB Outage Toggle:** মডেল বন্ধ করলে সাথে সাথে Deterministic Fallback Ranker চালু হয়; DB বন্ধ করলে In-Memory resilient snapshot থেকে কাজ চলতে থাকে।  
  4. **Accuracy & Conformance Panel:** Holdout self-test (`DMA-BRD-005` & `DMA-UTT-011`), Model Card (`r5-logreg-v1`), ও `6/6` Quarantined Rejects।

---

## ৩. এই প্রসেসটি কেন কাজ করে? (Why It Works)

1. **Multi-Signal Cross-Validation (একক সিগন্যালে বিশ্বাস নয়):**  
   পানির নেটওয়ার্কে শুধু মিটার বাড়লে লিক হয় না (বিলিং ব্যাচ হতে পারে), আবার শুধু সোশ্যাল মিডিয়া পোস্ট বাড়লেও পাইপ ফাটে না (গুজব বা ড্রেনেজ সমস্যা হতে পারে)। তাই `R1` (নাইট-ফ্লো স্ট্যাটিসটিক্স), `R2` (হাইড্রোলিক ও ওয়ার্ক-অর্ডার), `R3` (নাগরিক NLP), `R4` (ইমপ্যাক্ট ও ক্রু ক্যাপাসিটি) এবং `R5` (ML লিক-অনসেট স্কোরার) — এই ৫টি আলাদা সিগন্যাল ক্রস-চেক করে `Fusion Policy` সিদ্ধান্ত নেয়।
2. **Physics-Aware Feature Engineering:**  
   রাত ২টা–৪টার **Night Flow (`night_flow_kl_h`)** ব্যবহার করা হয়েছে, কারণ রাতে মানুষের ব্যবহার কম থাকে — তাই পটভূমির স্বাভাবিক কনজাম্পশন বাদ দিয়ে প্রকৃত ফিজিক্যাল লিক সবচেয়ে পরিষ্কারভাবে ধরা পড়ে। আর **Apparent Loss (`inflow_kl - metered_consumption_kl`)** নেগেটিভ হলেই বোঝা যায় মিটারিং বা বিলিং ব্যাচে অসামঞ্জস্য আছে।
3. **Human-in-the-Loop & Strict Guardrails:**  
   - কখনোই `theft`, `fraud`, `illegal use proven`, বা `confirmed leak` শব্দ ব্যবহার করা হয় না (`tests/unit/guardrails.test.ts` দিয়ে এনফোর্সড)।
   - অফলাইন লেবেল (`ground_truth_tag`) টাইপ-লেভেল (`Omit<DmaMetricRecord, "groundTruthTag">`) থেকেই ইনফারেন্স/র‍্যাংকিংয়ের বাইরে রাখা হয়েছে, যাতে কোনো Data Leakage না হয়।
   - প্রতিটি কেস ট্রানজিশন (`OPEN -> ASSIGNED -> ACKNOWLEDGED -> ESCALATED -> CLOSED`) কঠোর স্টেট মেশিন (`ALLOWED_TRANSITIONS`, ভুল ট্রানজিশনে HTTP `409 Conflict`) এবং `case_audit` টেবিলে অডিট লগ তৈরি করে।

---

## ৪. কোন কোন মডেল ও অ্যালগরিদম ব্যবহার হয়েছে ও কীভাবে কাজ করে?

আমাদের সিস্টেমে **Hybrid Intelligence Architecture** ব্যবহার করা হয়েছে — যেখানে Statistical Anomaly Detection, Hydraulic Rules, Bilingual NLP, Constrained Multi-Factor Ranking এবং একটি Trained Supervised ML Model একসাথে কাজ করে:

### (ক) R1 · Temporal / NRW Sentinel (`src/server/intel/r1-temporal.ts`)
- **পদ্ধতি:** Robust Median + **MAD (Median Absolute Deviation) Z-Score** + **7-day One-Sided CUSUM (Cumulative Sum)**।
- **কেন Median + MAD?** গড় (Mean) ও Standard Deviation আউটলায়ার বা স্পাইক থাকলে নষ্ট হয়ে যায়। Median ও MAD (`mad * 1.4826`, ফ্লোর `0.35`) বিলিং স্পাইক বা স্টেল ডেটা থাকলেও বেসলাইনকে নষ্ট হতে দেয় না।
- **CUSUM:** ছোট কিন্তু ধারাবাহিক লিক একদিনে না ধরা পড়লেও ৭ দিনের কিউমুলেটিভ সাম (`cusum = max(0, cusum + (z - 0.5))`) দিয়ে ক্রমবর্ধমান লিক ধরে ফেলে।
- **তিনটি প্যাটার্ন আলাদা করা:**  
  1. `billing_artifact`: `billing_batch` ফ্ল্যাগ বা `apparentLoss <= -20` + ফ্ল্যাট নাইট ফ্লো।  
  2. `physical_loss_uplift`: নাইট ফ্লো বেসলাইন থেকে `>= 12%` বৃদ্ধি অথবা `apparentLoss` বেসলাইনের `1.6x` (> `25 kL/d`)।  
  3. `heat_demand_surge`: আগের দিনের তুলনায় মিটারড (`>= 5.5%`) ও ইনফ্লো (`>= 5.0%`) একসাথে বাড়ে, কিন্তু নাইট ফ্লো পরিবর্তিত হয় না (`|ΔNF| < 5%`) — Scenario D-তে লিকের সাথে একসাথে ধরা পড়ে।

### (খ) R2 · Hydraulic / Stress Analyst (`src/server/intel/r2-hydraulic.ts`)
- **পদ্ধতি:** রুল-ভিত্তিক হাইড্রোলিক ও অপারেশনাল স্ট্রেস স্কোরিং।
- প্রেসার ড্রপ ইভেন্ট (`high`: `+0.35`, `medium`: `+0.22`, `low`: `+0.10`), ওপেন ওয়ার্ক অর্ডারের SLA (`<=36h`: `+0.35`, `<=72h`: `+0.22`) এবং সেন্সর হেলথ (`live`, `stale` `0.8x` স্কোর, `offline` `0.35` ক্যাপ + `roleGap`) হিসাব করে।
- `inflow_kl` অনুপস্থিত থাকলে (`null`) রো ফেলে না দিয়ে `partial metric (inflow_kl missing)` ফ্ল্যাগসহ ইনফারেন্স চালিয়ে যায়।

### (গ) R3 · Citizen Signal NLP (`src/server/ingest/normalize.ts` & `src/server/intel/r3-citizen.ts`)
- **পদ্ধতি:** Custom Bilingual Lexicon Normalization + Token Cosine/Set Similarity + Longest-Match Landmark Gazetteer।
- **কীভাবে কাজ করে:**  
  1. **Language Re-Detection:** ইনকামিং CSV-র `language` ট্যাগ বিশ্বাস না করে Unicode Bangla (`\u0980-\u09FF`) ও বাংলিশ কিওয়ার্ড (`pani`, `kom`, `nai`, `chap`, `raat`, ইত্যাদি) দিয়ে প্রকৃত ভাষা (`bn`, `en`, `banglish`, `mixed`) শনাক্ত করে।  
  2. **Cross-Language Deduplication:** `"পানি নেই"` ও `"no water"`-এর মতো বাংলা-ইংরেজি শব্দগুলোকে কমন ক্যাননিক্যাল টোকেনে (`water`, `none`, `pressure`, `low`, `waterlogging`) ম্যাপ করে `45 মিনিট` উইন্ডো ও `0.5` সিমিলারিটি থ্রেশহোল্ডে ডুপ্লিকেট গ্রুপ (`dupGroup`) করে। ফলে Scenario B-তে `10 raw -> 6 unique` হয়।  
  3. **Gazetteer & Ambiguity:** `dma_id_hint` না থাকলে ল্যান্ডমার্ক গেজেটিয়ার দিয়ে longest-match করে DMA বের করে; আর শুধু `"Mirpur"` বা মিক্সড জলবদ্ধতা+পানি সংকট থাকলে অনুমান না করে `review` ফ্ল্যাগ দেয়।

### (ঘ) R4 · Impact & Constraint Ranker (`src/server/intel/r4-ranker.ts`)
- **পদ্ধতি:** Multi-Criteria Weighted Scoring + Haversine Proximity + Shift Capacity Constraint।
- **৪টি ফ্যাক্টর (`0–5` স্কেলে দেখানো হয়):** `EV` (Evidence), `IM` (Population + Critical Site proximity via Haversine meters + Apparent loss), `SLA` (Work order urgency / burst), `CR` (Crew match)।
- **ওয়েট (`src/lib/policy.json`):** `temporal: 0.35`, `hydraulic: 0.25`, `citizen: 0.15`, `impactSla: 0.25`।
- **ক্রু ক্যাপাসিটি:** যেমন `CREW-N1` (রাতের Acoustic Survey) এক শিফটে সর্বোচ্চ ২টি কাজ করতে পারে (`maxJobsPerShift = 2`); ২টি অ্যাসাইন হয়ে গেলে ৩য়টির জন্য `capacity full (2/2)` দেখায়। দিনের ক্রু `off_shift` থাকলে রাতে অটো-অ্যাসাইন দেখায় না।

### (ঙ) R5 · Supervised ML Leak-Onset Model (`src/server/intel/logreg.ts`, `r5-features.ts`, `r5-ml.ts`, `src/lib/risk-model.json`)
- **কোন মডেল?** Dependency-free **L2-Regularized Binary Logistic Regression (`r5-logreg-v1`)**, যা বিশুদ্ধ TypeScript-এ ট্রেন করা (`800` epochs, learning rate `0.15`, L2 penalty `1e-3`, sigmoid threshold `0.5`)।
- **৫টি ইনপুট ফিচার (২৮-দিনের রোলিং উইন্ডো থেকে):**  
  1. `nfUpliftPct` (weight `+2.1292`)  
  2. `madZ` (weight `+1.4464`)  
  3. `cusum` (weight `+0.9790`)  
  4. `lossWideningPct` (weight `+2.1083`)  
  5. `meteredUpliftPct` (weight `-0.3045` — অর্থাৎ মিটারড ব্যবহার বেশি বাড়লে ফিজিক্যাল লিকের সম্ভাবনা কমে, যা বিলিং/হিট ডিমান্ড থেকে লিক আলাদা করতে সাহায্য করে!)
- **কীভাবে ব্যবহৃত হয়?** প্রতিটি ফিচার Z-score standardize (`(x - mean) / std`) হয়ে `sigmoid(bias + Σ w_i * z_i)` দিয়ে `P(leak onset)` দেয়। এটি শুধু **bounded confidence calibration (`±0.08`)** হিসেবে কাজ করে যাতে ML-এর ওয়েট কখনোই হিউম্যান-সেফ রুল বা থ্রেশহোল্ড বাইপাস করতে না পারে। মডেল আর্টিফ্যাক্ট না থাকলে heuristic fallback চলে।

### (চ) Fusion Policy & Deterministic Fallback Ranker (`fusion.ts` & `fallback-ranker.ts`)
- **Fusion:** একাধিক রোল একমত হলে (`isPhysicalLeak && citizen.uniqueCount >= 2`) কনফিডেন্স বাড়ে (`0.78`); কনফ্লিক্ট হলে (`Scenario B`) কনফিডেন্স `<= 0.45` ক্যাপ হয় ও `reviewRequired = true` হয়; `stale`/`offline` হলে যথাক্রমে `0.23` ও `0.36` পেনাল্টি দিয়ে `HIGH` কনফিডেন্স নিষিদ্ধ করে। যেকোনো লো কনফিডেন্স (`< 0.55`) অটোমেটিক্যালি `reviewRequired = true` পায়।
- **Fallback Ranker:** Kill-Switch চালু করলে ML ও R1/R3 ছাড়াই শুধুমাত্র Work Order SLA (`0.5`), Critical Sites (`0.3`), ও Crew match (`0.2`) দিয়ে নিরাপদ র‍্যাংক দেয় (`confidence = 0.30`, `reviewRequired = true`)।

---

## ৫. Accuracy কীভাবে হিসাব করা হয়? (How Accuracy Is Measured)

আমাদের প্রজেক্টে **৩ স্তরে Accuracy এবং Correctness** মাপা হয় — এবং বিচারকরা **Accuracy & Conformance Panel**-এ লাইভ দেখতে পারেন:

1. **ML Model Test Metrics (`src/server/intel/logreg.ts` -> `computeMetrics` ও `src/lib/risk-model.json`):**
   - `Data_Pack`-এর ৫৬-দিনের জেনারেটেড হিস্ট্রি ও অরিজিনাল স্যাম্পল রো থেকে মোট `409` দিনের ডেটাসেট (`118` পজিটিভ `physical_leak_onset` ও `406` নেগেটিভ) ব্যবহার করে ট্রেন/টেস্ট স্প্লিট (`n = 105` টেস্ট স্যাম্পল) এভালুয়েট করা হয়।
   - হিসাবকৃত মেট্রিক্স (`threshold = 0.5`):
     - **Accuracy:** `(TP + TN) / N` = `1.0` (`(13 + 92) / 105`)
     - **Precision:** `TP / (TP + FP)` = `1.0` (`13 / 13`)
     - **Recall:** `TP / (TP + FN)` = `1.0` (`13 / 13`)
     - **F1 Score:** `2 * Precision * Recall / (Precision + Recall)` = `1.0`
     - **ROC-AUC:** Rank-based pairwise win rate (`pos > neg` তুলনা) = `1.0`
     - **Brier Score (Calibration Error):** `mean((p - y)^2)` = `0.0003` (যত `0`-র কাছাকাছি, প্রোবাবিলিটি ক্যালিব্রেশন তত ভালো)
   - এগুলো `/api/model` এন্ডপয়েন্ট দিয়ে লাইভ UI Model Card-এ দেখা যায়।

2. **Holdout Self-Test (`GET /api/holdout` ও `Data_Pack/samples/holdout_injection.csv`):**
   - প্রোডাকশন কিউ মিউটেট না করেই আইসোলেটেড স্ন্যাপশটে অর্গানাইজারের দেওয়া `holdout_injection.csv` চালায় (যেখানে `inflow_kl` অনুপস্থিত = Partial Record!):
     - `DMA-BRD-005` (`night_flow_kl_h = 14.2` vs baseline `8.5`, `+67.1%` uplift, tag `physical_leak_onset`) -> সঠিকভাবে `flaggedSuspectedLoss = true` (`passed: true`)।
     - `DMA-UTT-011` (`night_flow_kl_h = 11.1` vs baseline `11.2`, `-0.9%`, tag `ok`) -> `flaggedSuspectedLoss = false` (`passed: true`, শূন্য False Positive)।

3. **Live Problem-Statement Conformance Matrix (`src/lib/conformance.ts` + `tests/unit/conformance.test.ts`):**
   - প্রতিটি সিনারিও এবং বেসলাইনে মোট ২৪টি চেক (`G1`–`G7` সবসময় + `A1`–`A3`, `B1`–`B4`, `C1`–`C5`, `D1`, `E1`–`E4`) লাইভ রান হয় এবং UI-তে `PASS` / `INACTIVE` / `FAIL` ব্যাজ দেখায়।
   - সাথে **৩৩/৩৩ অটোমেটেড Vitest টেস্ট** এবং **Concurrency Load Test (`npm run loadtest`)** দিয়ে `50` concurrent VU-তে `p95 = 22.02 ms` (< `250 ms` গেট) ও `0%` এরর প্রমাণিত।

---

## ৬. ব্যাকএন্ড, ডেটাবেজ ও Vercel রেসিলিয়েন্স

- **Three-Tier Persistence (`src/server/store/repository.ts`):**
  1. `PostgreSQL` (Drizzle ORM + `SELECT ... FOR UPDATE` ট্রানজ্যাকশনাল লকিং যখন IPv4 Pooler `DATABASE_URL` থাকে)
  2. `Supabase HTTPS REST` (`@supabase/supabase-js` ও `SUPABASE_URL` + `SUPABASE_SECRET_KEY` — IPv4 নেটওয়ার্ক ও Vercel Serverless-এ `db.<ref>.supabase.co:5432` IPv6-only সীমাবদ্ধতা ছাড়াই কাজ করে)
  3. `Degraded In-Memory` (ডেটাবেজ আউটেজ হলেও অ্যাপ বন্ধ হয় না, স্ট্যাটাস ব্যানারে জানিয়ে দেয়)।
- **Performance Caching:** Single-flight promise coalescing + `3000 ms` read-through cache (প্রতিটি রাইটে ইনভ্যালিডেট হয়) এবং PG health probe coalescing।

---

## ৭. বিচারকদের সম্ভাব্য প্রশ্ন ও প্রস্তুত উত্তর (Judge Q&A)

**প্রশ্ন ১: আপনারা কোন ML মডেল ব্যবহার করেছেন এবং কেন Deep Learning নয়?**  
**উত্তর:** *"আমরা লজিস্টিক রিগ্রেশন (`r5-logreg-v1`, TypeScript-এ ট্রেনকৃত) এবং Robust Statistical Signals (MAD Z-Score + 7-day CUSUM) ব্যবহার করেছি। প্রথমত, মিউনিসিপ্যাল ওয়াটার ডেটাসেট তুলনামূলক ছোট ও ট্যাবুলার (`465` মেট্রিক রো), যেখানে লজিস্টিক রিগ্রেশন + MAD ওভারফিটিং ছাড়াই `AUC = 1.0` এবং `Brier = 0.0003` দেয়। দ্বিতীয়ত, প্রতিটি সিদ্ধান্তের জন্য `logitContribution` দিয়ে অপারেটরকে ব্যাখ্যা দেখানো যায় (Explainability), এবং Vercel Serverless-এ কোনো ভারী Python/PyTorch রানটাইম ছাড়াই `< 1 ms`-এ ইনফারেন্স চলে।"*

**প্রশ্ন ২: `ground_truth_tag` কি মডেল বা র‍্যাংকিংয়ে ব্যবহার করা হয়েছে (Data Leakage)?**  
**উত্তর:** *"একদমই না। টাইপ-লেভেল থেকেই `InferenceMetricInput = Omit<DmaMetricRecord, "groundTruthTag">` ব্যবহার করা হয়েছে। তাছাড়া আমাদের `tests/unit/ground-truth-isolation.test.ts` টেস্ট সুইট স্ট্যাটিক্যালি এবং রানটাইমে প্রমাণ করে যে `groundTruthTag` পাল্টে দিলেও র‍্যাংকিং ১০০% অভিন্ন থাকে। এটি শুধুমাত্র অফলাইন ট্রেনিং/হোল্ডআউট ভ্যালিডেশনে ব্যবহৃত হয়।"*

**প্রশ্ন ৩: Scenario A-তে কনজাম্পশন বাড়লেও কেন লিক ধরেননি?**  
**উত্তর:** *"কারণ `DMA-JTR-002`-এ ইনফ্লো (`462 kL`) থেকে মিটারড কনজাম্পশন (`612 kL`) বেশি হওয়ায় Apparent Loss নেগেটিভ হয়েছে এবং নাইট ফ্লো ফ্ল্যাট (`14.1 kL/h`) ছিল। ফিজিক্যাল লিকে পানি বাইরে যায় বলে Apparent Loss পজিটিভ ও নাইট ফ্লো বেশি থাকে; নেগেটিভ Apparent Loss মানেই বিলিং ব্যাচ বা মিটারিং আর্টিফ্যাক্ট। তাই R1 একে `billing_artifact` ধরে এবং R5-এও `meteredUpliftPct`-এর ওয়েট নেগেটিভ (`-0.3045`)।"*

**প্রশ্ন ৪: Scenario B-তে বাংলা/বাংলিশ ও ডুপ্লিকেট রিপোর্ট কীভাবে হ্যান্ডেল করলেন?**  
**উত্তর:** *"আমরা CSV-র ভুল `language` ট্যাগ বাদ দিয়ে Unicode এবং Banglish token-এর মাধ্যমে ভাষা নতুন করে ডিটেক্ট করি। তারপর বাংলা-ইংরেজি ক্যাননিক্যাল ডিকশনারি দিয়ে টোকেন সিমিলারিটি (`>= 0.5`, `45 min` উইন্ডো) বের করে ১০টি রিপোর্টকে ৬টি ইউনিক ক্লাস্টারে নামাই এবং `dma_id_hint` না থাকা রিপোর্টগুলো ল্যান্ডমার্ক গেজেটিয়ার দিয়ে ম্যাপ করি। কিন্তু যেহেতু নাইট ফ্লো ফ্ল্যাট, তাই কনফিডেন্স `0.41`-এ ক্যাপ করে `Verification-first` ফ্ল্যাগ দেই।"*

**প্রশ্ন ৫: সেন্সর অফলাইন বা মডেল বন্ধ হয়ে গেলে সিস্টেম কীভাবে আচরণ করে?**  
**উত্তর:** *"সেন্সর `stale` হলে পুরোনো `obs_ts` রেখে র‍্যাংক ফ্রিজ করি ও `HIGH` কনফিডেন্স দিই না। `offline` হলে R2 ছাড়াই বাকি রোল ফিউজ করে `ROLE_GAP` দেখাই। আর পুরো ML/ইন্টেলিজেন্স ইঞ্জিন বন্ধ (Kill-Switch) করলে Deterministic SLA Fallback Ranker চালু হয়, যেখানে প্রতিটি রো-তে `reviewRequired = true` ও `confidence = 0.30` থাকে।"*

**প্রশ্ন ৬: দুইজন অপারেটর একসাথে একই কেস ট্রানজিশন করতে চাইলে কী হবে?**  
**উত্তর:** *"PostgreSQL মোডে `SELECT ... FOR UPDATE` রো লকিং এবং স্টেট মেশিন (`ALLOWED_TRANSITIONS`) ব্যবহার করা হয়েছে। কোনো কেস `OPEN` থাকলে সরাসরি `acknowledge` করা যায় না — সিস্টেম HTTP `409 Conflict` ফেরত দেয় এবং প্রতিটি বৈধ ট্রানজিশন `case_audit` টেবিলে অডিট লগ করে।"*

**প্রশ্ন ৭: Vercel-এ ডেপ্লয় করলে Supabase-এর IPv6 সমস্যা কীভাবে সমাধান করেছেন?**  
**উত্তর:** *"Supabase-এর ডাইরেক্ট হোস্ট (`db.<ref>.supabase.co:5432`) IPv6-only, যা Vercel-এ `ENOTFOUND`/`EHOSTUNREACH` দেয়। তাই আমরা `postgres` মোডের পাশাপাশি `@supabase/supabase-js` দিয়ে IPv4 HTTPS REST (`supabase-rest`) ব্যাকএন্ড সাপোর্ট দিয়েছি, সাথে single-flight `3s` read-through cache ও PG probe coalescing যোগ করেছি — ফলে `50` concurrent VU-তেও `p95 = 22.02 ms` ও `0%` এরর পাওয়া গেছে।"*

**প্রশ্ন ৮: ভুল বা করাপ্টেড ডেটা ইনজেস্ট হলে কী হয়?**  
**উত্তর:** *"Zod স্কিমা ও হিউম্যান ফিজিক্স ইনভ্যারিয়েন্ট (`night_flow_kl_h < inflow_kl / 24`) দিয়ে ভ্যালিডেট করা হয়। `invalid_ingest.csv`-এর ৬টি করাপ্টেড রো-ই (`6/6`) রো ইনডেক্স, ফিল্ড ও কারণসহ `ingest_rejects` টেবিলে কোয়ারেন্টাইন হয় — কোনো নীরব ড্রপ বা ক্র্যাশ হয় না।"*

---

## ৮. লাইভ ডেটা ভিজ্যুয়ালাইজেশন, মেট্রিক্স ও Backend API (FastAPI বনাম Next.js Route Handlers)

প্রেজেন্টেশনের সময় বিচারকরা **"Live visualization কী আছে?"**, **"Metrics কোথায় দেখছি?"**, অথবা **"FastAPI ব্যাকএন্ডের কী অবস্থা?"** জানতে চাইলে এই ৩টি পয়েন্ট সরাসরি দেখিয়ে বলবেন:

1. **Live Data Visualization (`DmaSignalsBoard.tsx`, `OsmMap.tsx`, `CommandQueue.tsx`):**
   - **Geographic Topology + Live Map:** `TOPOLOGY` (অফলাইন SVG: `2/8` GeoJSON পলিগন + `8` DMA সেন্ট্রয়েড + `5` ক্রিটিক্যাল সাইট) এবং `LIVE OSM` (ইন্টার‍্যাকটিভ Leaflet OpenStreetMap টাইলস, যা Scenario বা Case পরিবর্তনে লাইভ আপডেট হয়)।
   - **Interactive Night-Flow Trend Chart:** যেকোনো DMA কার্ডে ক্লিক করলে `GET /api/dmas/[id]` থেকে সর্বশেষ ১৪টি রেকর্ড নিয়ে **Night Flow vs Median Baseline SVG Trend Sparkline** এবং `obs_ts` বনাম `applied_ts` টেবিল দেখায়।
   - **Priority Bar + Factor Heatmap Grid:** `CommandQueue`-এ প্রতিটি DMA-র প্রায়োরিটি স্কোর বার, কনফিডেন্স ব্যাজ এবং `EV / IM / SLA / CR` ফ্যাক্টর সেল রিয়েল-টাইমে ভিজ্যুয়ালাইজ হয়।

2. **Built-in Live Grafana / Prometheus Dashboard + Docker Stack (`RunbookPanel.tsx` & `observability/`):**
   - **In-Browser 5s Live Scrape Board (`#docs`):** আলাদা Docker ছাড়াই Vercel/Next.js অ্যাপের ভেতরেই প্রতি `5s`-এ `/api/health`, `/api/metrics`, ও `/api/model` স্ক্রেপ করে **Rolling Latency Timeseries SVG Chart**, **Per-Route HTTP Traffic Bar Chart**, এবং ৬টি Grafana-স্টাইল KPI কার্ড (`Backend Mode`, `Intelligence Mode`, `Queue Compute ms`, `HTTP Requests`, `Fusion / Transitions`, `Quarantined Rows`) লাইভ দেখায়।
   - **Prometheus Metrics (`GET /api/metrics`):** `jalguard_http_requests_total`, `jalguard_ingest_rejects_total`, `jalguard_fusion_decisions_total`, `jalguard_case_transitions_total`, `jalguard_queue_compute_duration_ms`, `jalguard_queue_dmas_active`, `jalguard_model_disabled`, এবং `jalguard_backend_mode` এক্সপোজ করে।
   - **Optional Prometheus + Grafana Docker Profile (`docker-compose.yml` + `observability/`):** `docker compose --profile observability up --build` চালালে Prometheus (`:9090`) ও প্রি-কনফিগার্ড Grafana ড্যাশবোর্ড ([jalguard-overview.json](observability/grafana/dashboards/jalguard-overview.json), `:3001`) চালু হয়। *(নোট: এই Mac-এ Docker ইনস্টল করা না থাকায় ব্রাউজার-নেটিভ লাইভ বোর্ডটিই সরাসরি Vercel/Next.js-এ দেখানো হয়।)*
   - **Health Check (`GET /api/health`) & Structured Logs (`pino`):** PostgreSQL pooler, Supabase HTTPS REST স্কিমা রেডিনেস এবং সব টেবিলের রো-সংখ্যা চেক করে।

3. **Backend API Handling কেন আলাদা করে চোখে পড়বে (Next.js 15 Route Handlers vs FastAPI):**
   - **FastAPI বনাম আমাদের Unified API Architecture:** `HACKATHON_PLAYBOOK.md`-এর প্রাথমিক খসড়ায় FastAPI ভাবা হলেও, চূড়ান্ত সিস্টেমে **কোনো আলাদা Python/FastAPI সার্ভার ছাড়াই ১১টি Next.js 15 TypeScript Route Handler (`src/app/api/*`)** ব্যবহার করা হয়েছে — ফলে Vercel Serverless-এ একটাই ডিপ্লয়মেন্ট, শূন্য CORS ঝামেলা, ও কোনো অতিরিক্ত cold-start থাকে না।
   - **API ইঞ্জিনিয়ারিংয়ের ৭টি স্ট্যান্ডআউট ফিচার (বিচারকদের বলার জন্য):**
     1. **Centralized Telemetry & Policy Wrapper (`src/server/api/http.ts`):** প্রতিটি `jsonOk()` / `jsonError()` স্বয়ংক্রিয়ভাবে `recordApiRequest(route, status)` দিয়ে Prometheus কাউন্টার আপডেট করে এবং `X-Policy-Version` ও `Cache-Control: no-store` হেডার যোগ করে (`vercel.json`-এও এনফোর্সড)।
     2. **Strict Zod Contract (`400 Bad Request`):** `/api/cases/[id]/transition`, `/api/replay`, `/api/resilience`, ও `/api/ingest`-এর সব ইনপুট Zod স্কিমা দিয়ে ভ্যালিডেট হয়।
     3. **Transactional Concurrency Guard (`409 Conflict`):** কেস ট্রানজিশনে PostgreSQL মোডে `SELECT ... FOR UPDATE` রো-লকিং চলে এবং অবৈধ স্টেট ট্রানজিশনে (`OPEN -> acknowledge`) `HTTP 409 Conflict` ফেরত দেয়।
     4. **Zero-Leakage Serialization (`/api/dmas/[id]`):** API রেসপন্স পাঠানোর আগেই `groundTruthTag` স্ট্রিপ করা হয় — ক্লায়েন্ট/ইনফারেন্স লেভেল কখনোই লেবেল দেখতে পায় না।
     5. **Single-Flight Coalescing & Read-Through Cache (`src/server/store/repository.ts`):** `3000 ms` read-through ক্যাশে ও write invalidation থাকায় `50` concurrent VU লোড টেস্টেও `p95 = 22.02 ms` (< `250 ms` গেট) ও `0%` এরর পাওয়া গেছে।
     6. **Three-Tier Database Failover (`Inspect /api/health`):** `PostgreSQL Pooler -> Supabase HTTPS REST (IPv4) -> Degraded In-Memory` — একটি লেয়ার ব্যর্থ হলেও API `500` ক্র্যাশ না করে নিরাপদ উত্তর দেয়।
     7. **Live Route Health & Model Card (`GET /api/model`, `RunbookPanel`):** প্রতিটি API রুটের HTTP স্ট্যাটাস ও `ms` ল্যাটেন্সি এবং `r5-logreg-v1` মডেলের ওয়েট/মেট্রিক্স রিয়েল-টাইমে ইন্সপেক্ট করা যায়।
