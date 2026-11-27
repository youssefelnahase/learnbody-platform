# LearnBody Platform (`learn.elnahas.pp.ua`)

Built with **vinext** (Next.js App Router on Vite) + **Cloudflare Workers** + **Tailwind CSS v4** + **Supabase** (Postgres + Auth + RLS) + **Cloudflare R2** (`learnbody-videos`, private bucket).

## Local Development

1. Copy `.env.example` to `.env.local` and fill in Supabase & R2 keys.
2. Ensure SQL migrations `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_api_grants.sql` are applied in Supabase SQL Editor.
3. Seed the database & upload Sensation v4 video to private R2:
   ```bash
   node scripts/seed.mjs
   ```
4. Run checks and start dev server:
   ```bash
   npm run typecheck
   npm test
   npm run dev
   ```

## Scripts

- `npm run dev` — Start local vinext dev server (`http://localhost:3000`)
- `npm run build` — Build Cloudflare Workers production bundle
- `npm run start` — Preview built Worker locally
- `npm run deploy` — Deploy to Cloudflare Workers (`vinext-cloudflare deploy`)
- `npm run typecheck` — Run TypeScript check
- `npm test` — Run Vitest unit tests

## Hosting & Deployment Notes (Cloudflare Workers)

- **Hosting Choice:** Cloudflare Workers via `vinext` + `@vinext/cloudflare` (`wrangler.jsonc`).
- **R2 Bucket:** `learnbody-videos` (Private, `WEUR`, `r2.dev` disabled, CORS configured for `localhost:3000` and `learn.elnahas.pp.ua`).
- **Official Support Email (Zoho Mail):** `support@elnahas.pp.ua` (and optional `noreply@elnahas.pp.ua` for custom Auth SMTP).
- **Medical Review Gate:** `sensation` is seeded as `in_review` and `action-potential` as `draft`. Only promote to `published` inside `/admin/lessons` after confirming [content/sensation/sensation-english-review.md](../content/sensation/sensation-english-review.md) and [content/sensation/sensation-review-checklist.md](../content/sensation/sensation-review-checklist.md).

## Differences & Extensions vs. V1 Spec

- Implemented v2.0 architecture directly: English-first (`LTR`) with seamless `EN | عربي` switcher (`RTL` mirroring and `/ar/*` SEO routes with `hreflang`), `Courses -> Modules -> Lessons -> Assets`, `Learning Paths`, and full `/admin` dashboard.
- Combined course tabs into `Overview | Notes | Quiz | Flashcards | Transcript` so both v2 and V1 features are accessible on one screen.
- Added manual access granting in `/admin/students` so post-purchase experiences (all 5 MCQs, all 6 flashcards, and name+email watermarked PDF downloads) can be tested prior to enabling live payments.
- Hid social proof counters and learner reviews automatically whenever real database counts are `0`.
