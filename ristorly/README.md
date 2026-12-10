# Ristorly

Restaurant operating system for Uganda and East Africa. *Discover. Order. Manage. Grow.*

**Status: Phase 1 (Foundation).** See [Feature status](#feature-status) and `docs/KNOWN_LIMITATIONS.md`.

## Stack
Next.js 14 (App Router) · TypeScript (strict) · Tailwind CSS · Supabase (Postgres, Auth, RLS) · Zod · React Hook Form · Vitest.

## Setup
Requires Node 20+, Docker (for local Supabase) and the Supabase CLI.

```bash
npm install                 # generates package-lock.json: COMMIT IT (then use `npm ci`)
npx supabase start          # prints API URL, anon key, service_role key
npx supabase db reset       # applies supabase/migrations
cp .env.example .env.local  # fill in URL + keys from `supabase start`
npm run dev                 # http://localhost:3000
```
Local sign-up emails are caught by Supabase's Inbucket (URL printed by `supabase start`).

## Scripts
| Command | Purpose |
|---|---|
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm test` | i18n key check + unit tests (no database needed) |
| `npm run i18n:check` | Translation key/placeholder consistency |
| `npm run test:rls` | Cross-restaurant isolation tests against **local** Supabase (set `RLS_*` vars) |
| `npm run build` | Production build |

## Deploying (Vercel + hosted Supabase)
1. Create a Supabase project; run `npx supabase link --project-ref <ref>` then `npx supabase db push`.
2. In Supabase Auth settings set Site URL to your domain and add `https://<domain>/auth/callback` to redirect URLs. Keep email confirmation **on**.
3. In Vercel set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` (server-only; never `NEXT_PUBLIC_`).
4. Configure a real SMTP provider in Supabase (the built-in mailer is rate-limited).
5. Health check: `GET /api/health`.

## Structure
```
supabase/migrations/   schema, RLS, create_restaurant()
src/app/               routes: (auth), onboarding, dashboard/*
src/actions/           server actions (validate -> authorize -> write)
src/lib/               permissions, validation (Zod), supabase clients, auth context
src/components/        ui/, layout/, forms/
tests/unit, tests/rls  tests
docs/                  architecture, database, limitations
```

## Phase 2: menu, public storefront, QR
- **Menu** (`/dashboard/menu`): categories (create/edit/delete/reorder/hide), dishes (photo, price in UGX/KES/TZS/RWF/USD, available / sold out today / unavailable, featured, popular, show/hide, archive), variants (own full price) and add-ons (extra price). Owners/managers write; every other role reads.
- **Public storefront** (`/r/<slug>`): no login. Shows branding, description, contact, WhatsApp chat, open/closed status and hours, branches with directions, menu with photos/prices/options. Language switcher on the page. Publish it in **Settings -> Public storefront**; until then only your team can preview it.
- **QR codes** (`/dashboard/qr`): one permanent restaurant code (`/r/<slug>`) plus one per branch (`/r/<slug>?b=<token>`); PNG/SVG download, print layout, branch-code regeneration (restaurant URL never changes). Ordering is **not** implemented: codes open the menu for viewing.
- **Translations**: owners type category/dish/restaurant translations (Kiswahili, Luganda); missing ones fall back to the default language.

**Set up for Phase 2:** run the new migration (`npx supabase db reset` locally / `db push` hosted; it also creates the public `menu-images` storage bucket, 2 MB, jpeg/png/webp). Set `NEXT_PUBLIC_SITE_URL` to your real **https** address before printing QR codes (the QR page warns if it points to localhost). Dependencies added: `qrcode`, `@types/qrcode`.

## Languages
English, Luganda, Kiswahili. Luganda and Kiswahili are **unreviewed drafts**; see `docs/I18N.md`.

## Feature status
**Implemented (Phase 1):** email/password auth, email confirmation, password reset; restaurant onboarding (atomic RPC: restaurant + main branch + owner + 14-day trial + audit entry); six roles and permission matrix; RLS on all tables; dashboard shell (responsive sidebar and mobile drawer); overview (real counts); branches (list/add); team (read-only roster); subscription (read-only); restaurant settings; **multilingual UI (en/lg/sw) with a language selector, per-user persisted language, translated validation messages, and owner-written restaurant name/description translations**; security headers; health endpoint.

**Also implemented (Phase 2):** menu management, public storefront, QR codes, image upload, translated menu content (see above).

**Not implemented (designed in docs/, no code yet):** QR *ordering*, tables, reservations, orders, kitchen display, payments, **receipts**, staff invitations, inventory, customers, loyalty, analytics, notifications, billing, platform admin UI, AI assistant.
