# Technical audit — Phase 1 stabilisation

## Verification status (honest record)
The authoring sandbox has **no access to the npm registry** (`npm install` produced nothing; `npm ping` unreachable).
| Command | Result |
|---|---|
| `npm ci` | NOT RUN (no lockfile, no registry) |
| `npm run lint` | NOT RUN |
| `npx tsc --noEmit` | NOT RUN |
| `npm test` | NOT RUN |
| `npm run test:rls` | NOT RUN (needs local Supabase) |
| `npm run build` | NOT RUN |
| Node smoke test of permission matrix | PASSED |
No claim of build, lint, type or test success is made. Production readiness: **not established**.

## Findings fixed by static review
1. **Middleware never ran (critical).** `middleware.ts` sat at repo root while the app uses `src/`; Next ignores it. Moved to `src/middleware.ts`. (Page-level `requireTenant`/`requirePermission` and RLS still protected data, so this was a UX/defence-in-depth gap, not a data leak.)
2. **Vulnerable framework version.** Next 14.2.15 is affected by the middleware authorization-bypass advisory (CVE-2025-29927, fixed in 14.2.25). Bumped to 14.2.25. Run `npm audit` after install for anything newer.
3. **Missing Supabase CLI config.** Added `supabase/config.toml` (email confirmation on, local redirect URL).
4. Added `.nvmrc` (Node 20).

## Verified by reading (no change needed)
Service-role key only in `admin.ts` behind `server-only`; no `NEXT_PUBLIC_` secret; all writes validated with Zod; no string-built SQL (RPC/params only); open-redirect guard on `next`; column-level grants; RLS on every table; permission checks in every server action.

## Remaining risks
Unrun toolchain (see above); no rate limiting; no CSP; PKCE reset links must be opened in the same browser; hand-written DB types; `supabase/config.toml` keys may need adjusting for your CLI version (`npx supabase init` regenerates).

## Files
Created: `src/middleware.ts` (moved), `supabase/config.toml`, `.nvmrc`, `docs/AUDIT.md`. Modified: `package.json`, `README.md`. Deleted: root `middleware.ts` (moved).

## Finish verification (on a networked machine)
```
nvm use && npm install && git add package-lock.json
npm ci && npm run lint && npx tsc --noEmit && npm test && npm run build
npx supabase start && npx supabase db reset && npm run test:rls
```
Paste any errors back and they can be fixed directly.

## Addendum — multilingual change
New code: `src/i18n/*`, `src/actions/{locale,translations}.ts`, migration `20261103000002_i18n.sql`, selector, translations form, tests. Verified here: `node scripts/check-i18n.mjs` (PASSED) and a Node smoke test of the translator (PASSED). NOT run: lint, tsc, vitest, build, RLS suite (no registry / no database).

## Addendum: Phase 2 (menu, storefront, QR)
Security review by reading: public access is column- and row-limited; no service-role use on public routes; all menu writes derive the restaurant from the server tenant and re-check role in SQL; QR download builds URLs only from the caller's own data; storage writes are scoped to the restaurant UUID prefix. Verified by execution: `node scripts/check-i18n.mjs` PASSED; Node smoke test of money/hours/availability/QR PASSED; syntax-only `tsc` scan clean. NOT executed: npm ci, lint, full tsc, vitest, build, RLS suites, migration application.
Files created: migration `20261104000003_menu_storefront_qr.sql`; `src/lib/{money,hours,availability,qr-url,qr.server,qr-targets,images,menu-validation,storefront,translations-load}.ts`; `src/actions/{menu,storefront}.ts`; menu/QR/storefront pages and components; tests `tests/unit/menu.test.ts`, `tests/rls/menu-storefront.test.ts`. Modified: `package.json` (+qrcode), `src/actions/translations.ts` (generalised), `src/lib/{utils,permissions}.ts`, nav, settings, overview, i18n dictionaries, docs. Deleted: none.
