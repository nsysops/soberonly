# SoberOnly v3

The strictly sober social network. Started in Omaha, expanding nationwide.

## What Is Included
- **Frontend (`index.html`, `src/`):** Production Vite app wired to your existing Supabase project (`rgxzfzodlcjdmlsckihp.supabase.co`), keeping current accounts, calendars, and live `official_updates`, plus all 500 verified Omaha AA and NA meetings bundled in `public/data/omaha-meetings.json`.
- **Database Upgrade (`supabase/migrations/001_v3_nationwide_automation.sql`):** Idempotent schema for nationwide cities, `city_sources`, `sober_listings`, `company_posts`, `event_submissions`, `city_requests`, `feedback_reports`, `digest_settings`, `milestone_cheers`, `crew_polls`, `plan_messages`, and `push_devices`.
- **Automated Multi-City Pipeline (`automation/` + `supabase/functions/`):** Standardized AA TSML and NA BMLT connectors plus 3 layer sober only guardrails (hard blocklist, optional AI classifier, deduplication and organizer lock protection).
- **CI/CD (`.github/workflows/`):** Automatic GitHub Pages deployment on push to `main` and daily scheduled city sync.

## Local Development
```bash
npm install
npm run dev
```

## Tests & Build
```bash
npm run test:guardrails
npm run sync:cities -- --dry-run
npm run build
```

See [SETUP_AND_DNS.md](./SETUP_AND_DNS.md) for GoDaddy DNS records and Supabase activation steps.
