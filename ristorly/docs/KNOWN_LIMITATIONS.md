# Known limitations (Phase 1)

- **Not executed in the authoring environment.** The code was written offline: dependencies were not installed, so `npm install`, typecheck, lint, build, vitest and the RLS suite have NOT been run. Only the permission matrix was smoke-tested with Node. Expect to fix small type or lint issues on first run.
- `package-lock.json` is not included (needs network). Run `npm install` and commit it.
- No generated Supabase types; `src/types/db.ts` is hand-written. Prefer `supabase gen types` once running.
- One active restaurant per user in the UI (the schema supports many).
- No staff invitations yet; the Team page is read-only.
- No plan-change or payment flow; subscription status is display-only. No expiry job yet (grace/expiry transitions need a scheduled function).
- No rate limiting beyond Supabase Auth's defaults; add edge rate limits before public launch.
- No CSP header yet (needs nonce setup with Next).
- Not browser/device tested on real Android devices.
- Receipts are not tax invoices. Confirm Uganda fiscal requirements (e.g. URA e-invoicing) with a local advisor before issuing anything as a tax document.
- **Translations:** Kiswahili and Luganda are unreviewed drafts; Luganda is mostly English fallback. Production needs fluent-speaker translation and review (docs/I18N.md).
- Menu, booking, ordering, receipt and notification UIs do not exist yet, so their translation is architecture + dictionary keys only (receipt labels), not working screens.
- The i18n code and migration 2 were also written offline: not compiled and not run against Postgres. Only the translator logic was smoke-tested in Node (plurals, fallback, locale negotiation, UGX digits unchanged).

## Phase 2
- **Nothing in Phase 2 has been compiled or run.** Registry unreachable again: `npm ci`, lint, `tsc`, vitest, build and the RLS suites were NOT executed. Done instead: syntax-only TypeScript scan (no TS1xxx errors), i18n key check, and Node smoke tests of money, opening hours, availability, QR URL logic (all pass). The migration SQL has never been applied to Postgres; expect to fix small mistakes on first run.
- Storage bucket policies and the image upload flow are untested (need the Supabase storage service). Image files are publicly readable by URL (unguessable UUID paths, but not private); old files are removed best-effort on replace/remove, so orphans are possible.
- One opening period per day in the editor (schema allows up to 3). Hours are per restaurant, not per branch.
- Variant/add-on names have no translation editor yet. No drag-and-drop ordering (up/down buttons). No per-branch item availability. Archived dishes can't be restored from the UI.
- Public pages are rendered per request (no caching/ISR yet). No sitemap. `qr_token` is public by design (it is in the printed URL).
- Reordering and some updates are several sequential queries (not one transaction); acceptable for small menus.
- No QR ordering, payments, kitchen, inventory, loyalty or AI (out of scope for this phase).
