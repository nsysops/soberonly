# SoberOnly v3 Hosting, DNS & Supabase Setup Guide

## 1. Test Your Live Preview First (Zero Downtime)
Your v3 site deploys automatically to GitHub Pages whenever changes land on `main`:
- Live preview URL: `https://nsysops.github.io/soberonly/`
- Your existing `soberonly.com` keeps running untouched until you update GoDaddy DNS below.

## 2. Point `soberonly.com` & `www.soberonly.com` in GoDaddy
1. Open **GitHub Repository -> Settings -> Pages -> Custom domain**, enter `www.soberonly.com`, and click **Save**. (After DNS propagates, turn on **Enforce HTTPS**.)
2. Log in to **GoDaddy -> My Products -> DNS Management** for `soberonly.com`:
   - **Edit the `www` CNAME record:**
     - Name: `www`
     - Value: `nsysops.github.io` (replaces `custom-domains.chatgpt.site`)
   - **Replace the apex `@` A records** with GitHub Pages IPs:
     - `185.199.108.153`
     - `185.199.109.153`
     - `185.199.110.153`
     - `185.199.111.153`
3. Wait 10 to 30 minutes for DNS propagation and HTTPS certificate issuance.

## 3. Add Your Live URLs to Supabase Auth
In **Supabase Dashboard -> Authentication -> URL Configuration**:
- Site URL: `https://www.soberonly.com`
- Additional Redirect URLs:
  - `https://www.soberonly.com/**`
  - `https://soberonly.com/**`
  - `https://nsysops.github.io/soberonly/**`

## 4. Enable the Improved v3 Backend Tables & Automation
Run the SQL migration once (safe to re-run, touches zero existing user accounts):
1. Open **Supabase Dashboard -> SQL Editor**.
2. Paste the contents of `supabase/migrations/001_v3_nationwide_automation.sql` and click **Run**.

Then turn on daily automated multi-city syncing via **either** option:
- **Option A (GitHub Actions, easiest):** Add these Secrets in **GitHub -> Settings -> Secrets and variables -> Actions**:
  - `SUPABASE_URL`: `https://rgxzfzodlcjdmlsckihp.supabase.co`
  - `SUPABASE_SERVICE_ROLE_KEY`: from Supabase Project Settings -> API
  - `AI_CLASSIFIER_API_KEY`: (optional) OpenAI API key for Layer 2 sober minded classification
  - `RESEND_API_KEY`: (optional) Resend key for broken feed alerts
- **Option B (Supabase Edge Functions):** Run `bash scripts/deploy-supabase.sh` locally to deploy `sync-cities` and `weekly-digest`.

## 5. Adding a New City (Zero Code Changes)
Once `001_v3_nationwide_automation.sql` is applied, add a row to `public.cities` and add that city's AA TSML, NA BMLT, or sober JSON feed to `public.city_sources`. The daily sync pulls, filters through the 3 layer sober guardrails, and publishes straight to both the website and future native apps.
