# Setup & Deployment Guide (Vercel + Supabase)

## 1. Prerequisites

- **Node.js** `>= 20` and **npm** `>= 10`
- A **Supabase** project (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and the IPv4 **Supavisor Pooler** `DATABASE_URL`)
- A **Vercel** account connected to `https://github.com/shafin027/JALGUARD.git`

## 2. Database Setup (Supabase)

1. **Important IPv4 Note for Vercel:** Direct Supabase hostnames (`db.<ref>.supabase.co:5432`) resolve to IPv6 only (`AAAA` record) and are unreachable from Vercel serverless functions and IPv4-only local networks. In Supabase Dashboard → **Connect → Connection String**, select **Transaction Pooler (port 6543)** (`aws-0-<region>.pooler.supabase.com:6543`) and set it as `DATABASE_URL` (URL-encoding any special characters in your password).
2. Create the tables and enable Row Level Security (RLS) using either:
   - **Supabase SQL Editor:** paste and run `supabase/migrations/0001_init.sql`
   - **Or Drizzle CLI:** `DATABASE_URL="<session-or-direct-uri>" npm run db:push`
3. Seed the baseline Data_Pack + 8-week extended history:
   ```bash
   npm run seed
   ```

## 3. Environment Variables (`.env` & Vercel Project Settings)

Configure these keys in `.env` (local) and **Vercel → Project Settings → Environment Variables**:

| Variable                               | Visibility   | Purpose                                                   |
| -------------------------------------- | ------------ | --------------------------------------------------------- |
| `DATABASE_URL`                         | Server-only  | Supabase Supavisor IPv4 Pooler Postgres URI (`port 6543`) |
| `SUPABASE_URI`                         | Server-only  | Direct/session Postgres URI for migrations (`port 5432`)  |
| `SUPABASE_URL`                         | Server-only  | Project HTTPS endpoint (`https://<ref>.supabase.co`)      |
| `SUPABASE_SECRET_KEY`                  | Server-only  | Server secret key (never prefix with `NEXT_PUBLIC_`)      |
| `SUPABASE_PUBLISHABLE_KEY`             | Public-safe  | Publishable client key                                    |
| `NEXT_PUBLIC_SUPABASE_URL`             | Browser-safe | Optional client Supabase URL for Realtime                 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe | Optional client publishable key                           |
| `POLICY_VERSION`                       | Public-safe  | Active ranking policy identifier (`v1.0.0`)               |

## 4. Deploy to Vercel

```bash
vercel login
vercel link
vercel env pull .env.local
vercel --prod
```

Or import `https://github.com/shafin027/JALGUARD.git` directly in the Vercel Dashboard with the Next.js preset and add the environment variables above.

## 5. Health Verification & Scenario Replay

- Health check: `GET /api/health` (verifies Postgres pooler, Supabase HTTPS REST, and table counts)
- Prometheus metrics: `GET /api/metrics`
- Scenario replay CLI: `npm run replay B` (`base`, `a`, `b`, `c`, `d`, `e`, `reset`)
- Ingest + holdout validation: `npm run validate:ingest`
- Concurrency load test: `npm run loadtest` (against `http://127.0.0.1:3102`, pass `BASE_URL` or arg for deployed URL)
