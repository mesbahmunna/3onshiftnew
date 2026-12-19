# 3onShift

AI receptionist SaaS for restaurants (phone calls, website voice & chat, menu ordering, table reservations, SMS payment links, and restaurant payouts).

## Independent Hosting Stack

- **Frontend & SSR / API**: TanStack Start + Vite + Nitro (`preset: "vercel"`) deployed to **Vercel**
- **Database, Auth, Storage & Realtime**: Standalone **Supabase** project (`@supabase/supabase-js`) with SQL migrations in `drizzle/migrations/`
- **AI**: Direct **OpenAI** API (`OPENAI_API_KEY`) for chat, voice previews, live speech, and SIP; optional **Gemini** API (`GEMINI_API_KEY`) for menu extraction
- **Telephony**: Direct **Twilio** REST API (`TWILIO_ACCOUNT_SID`, AU1 voice + US1 SMS)
- **Payments**: Direct **Stripe** SDK (`STRIPE_SANDBOX_API_KEY` / `STRIPE_LIVE_API_KEY`)
- **Email**: Direct **Resend** API (`RESEND_API_KEY`)
- **Scheduled Cleanup**: Vercel Cron (`/api/cron/call-recording-cleanup` in `vercel.json`)

## Local Development

```sh
npm install
cp .env.example .env
# Fill in your new Supabase and API credentials in .env
npm run dev
```

## Connecting Your New Supabase Database

1. Create a new project at https://supabase.com/dashboard.
2. Apply all SQL migrations in `drizzle/migrations/` (`0000` through `0029`) in order (via `psql "$DATABASE_URL"` or Supabase SQL Editor / `drizzle-kit`).
3. Update the `internal_hooks` URL in Postgres if you use a custom domain (migration `0023_team_email_hook.sql` defaults to `https://3onshift.com/api/public/notifications/email`).
4. In Supabase Auth settings, configure your site URL and redirect URLs (`/reset-password`), and disable public sign-up if using admin-only restaurant provisioning (`provisionRestaurantAccount`).
5. Put your new `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` into `.env` (local) and Vercel Environment Variables (production/preview).

## Connecting a New GitHub Repo & Deploying to Vercel

```sh
git init
git add .
git commit -m "Initial standalone setup for Vercel and Supabase"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

Then import your GitHub repository in Vercel, add all environment variables from `.env.example`, and deploy.
