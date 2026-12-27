#!/usr/bin/env bash
set -euo pipefail

PROJECT_REF="rgxzfzodlcjdmlsckihp"
echo "Linking Supabase project ${PROJECT_REF}..."
npx supabase link --project-ref "${PROJECT_REF}"

echo "Pushing database migration..."
npx supabase db push

echo "Deploying Edge Functions..."
npx supabase functions deploy sync-cities
npx supabase functions deploy weekly-digest

echo "Done. Set RESEND_API_KEY and optional AI_CLASSIFIER_API_KEY with:"
echo "  npx supabase secrets set RESEND_API_KEY=your_key"
echo "  npx supabase secrets set AI_CLASSIFIER_API_KEY=your_key"
