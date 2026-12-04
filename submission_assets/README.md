# JalGuard — Submission Assets Folder

This folder consolidates the **Architecture Diagram** and **Synthetic Data Links / Exported Dataset** in one place for hackathon submission and presentation review.

## Contents

1. [`architecture-diagram.svg`](./architecture-diagram.svg) — Standalone vector diagram covering Ingest/Quarantine, 3-Tier Supabase Persistence, Intelligence Roles R1–R5, Fusion + Kill-Switch Fallback, Unified Next.js 15 API Layer, Operator Console, and Prometheus/Grafana Observability.
2. [`ARCHITECTURE_DIAGRAM.md`](./ARCHITECTURE_DIAGRAM.md) — Mermaid diagrams (end-to-end architecture + concurrency sequence) for GitHub/Notion/Docs rendering.
3. [`SYNTHETIC_DATA_LINKS.md`](./SYNTHETIC_DATA_LINKS.md) — Direct GitHub URLs, local links, provenance rules, and live API inspection paths for both the `Data_Pack` and team-generated synthetic datasets.
4. [`synthetic_extended_history_56d.csv`](./synthetic_extended_history_56d.csv) — Generated 56-day baseline telemetry export (`448` rows, `seed = 20261204`, `generated = true`, `source = generated`).
