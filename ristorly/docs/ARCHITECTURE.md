# Architecture

Modular monolith on Next.js. Browser -> Server Components / Server Actions -> Supabase (Postgres with RLS).

## Security layers (defence in depth)
1. **Middleware** refreshes the session and gates `/dashboard`, `/onboarding`, `/reset-password` (uses `auth.getUser()`, which revalidates the token).
2. **Server actions** validate with Zod, check the permission matrix (`src/lib/permissions.ts`), then write.
3. **RLS** is the authority. Even a bug in layers 1-2 cannot cross tenants.
4. Writes use column-level `GRANT`s; clients cannot set `status`, `restaurant_id` on update, or touch `audit_logs`/`subscriptions`.
5. Tenants are created only by `create_restaurant()` (SECURITY DEFINER, `search_path=''`), atomically.
6. The service-role client lives in `src/lib/supabase/admin.ts` behind `server-only`.

## Roles
Owner, Manager, Cashier, Waiter, Kitchen, Inventory manager. `restaurant_members.branch_id` NULL = restaurant-wide; set = one branch. Only restaurant-wide owners/managers get administrative rights in RLS.

## Planned modules (designs; not built)
**Receipts** (critical rules):
- `receipts`: `restaurant_id, branch_id, order_id, receipt_number, kind (receipt|refund_note|cancellation), status, currency_code, subtotal, discount_total, tax_total, total, amount_paid, balance_due, issued_by, issued_at`, plus snapshot columns for restaurant name/address/contact at issue time.
- `receipt_items`: copied from `order_items` at issue time (name, qty, unit price, line total, tax). Never joined live to `menu_items`, so later price edits cannot change history.
- Numbering: per-restaurant counter row locked with `SELECT ... FOR UPDATE` inside the issuing transaction -> gap-free `RCT-<branch>-<yyyy>-<seq>`; `UNIQUE(restaurant_id, receipt_number)`.
- Idempotency: `UNIQUE(order_id, kind, payment_id)` plus an idempotency key on the API so retries return the same receipt.
- Receipts are immutable. Corrections are new rows (refund note / cancellation) linked to the original; `UPDATE`/`DELETE` revoked.
- Generated server-side from `orders` + verified `payments` only. A receipt is not a payment confirmation and not a tax invoice unless fiscal integration exists.
- Two renderers over one data model: A4 PDF and 58/80 mm thermal (HTML print CSS).

**Payments:** `PaymentProvider` interface (`initialize`, `verifyWebhook`, `getStatus`, `refund`) with Mock/Sandbox, MTN MoMo, Airtel Money, Cash adapters. Orders become paid only from verified webhook events or an audited cash settlement by a permitted role. `webhook_events` stores raw payloads with a unique provider event id (replay-safe).

**Reservations:** `EXCLUDE USING gist (table_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status IN ('pending','confirmed','seated'))` enforces no overlap at the database level.

**Orders:** public order submit via a server route that re-prices from `menu_items`, snapshots into `order_items`, and takes a client idempotency key. Table identity comes from a signed/random `qr_token` stored per table, never from editable URL parameters.

**AI assistant:** read-only tools over aggregate views; no write or financial tools.


## Phase 2 additions (implemented)
**Public read model.** Anonymous visitors use the normal anon key; Postgres decides what they see. `is_public_restaurant()`, `is_public_menu_item()` and `is_public_translation()` (SECURITY DEFINER, no data returned) back `to anon, authenticated` SELECT policies: restaurant published + active + not deleted; category visible + not deleted; item published + not archived + in a visible category. Anonymous access is also **column-limited** (`GRANT SELECT (cols) ... TO anon`), so private columns such as `created_by` or `country_code` are unreadable even for published restaurants. The service-role key is never used for public pages. Signed-in members of an unpublished restaurant see it through their member policies (preview).

**Writes.** Categories: direct inserts/updates with column grants + owner/manager (restaurant-wide) RLS. Items/variants/add-ons: only through `save_menu_item(p_restaurant, p_item jsonb)` (SECURITY DEFINER): checks role, category ownership, image path prefix, integer price bounds, option limits, and syncs variants/add-ons in one transaction. The restaurant id always comes from the server-side tenant, never the form. Branch-scoped staff never gain menu/storefront admin rights (`has_restaurant_role` requires `branch_id IS NULL`).

**Money.** Integer minor units + ISO code; `src/lib/money.ts` parses user input with string/integer maths only (no floats). Variant price = full price; add-on price = extra.

**QR.** `branches.qr_token` (12 chars). Restaurant QR = `/r/<slug>` (permanent). Branch QR = `/r/<slug>?b=<token>`; `rotate_branch_qr()` replaces the token (owner/manager, audited); old branch codes still land on the restaurant page. QR payloads are built server-side from the caller's own restaurant and refused unless https (or http on localhost).

**Images.** Public bucket `menu-images`; object path starts with the restaurant UUID; storage RLS lets only that restaurant's owner/manager write; the browser downsizes photos before upload; the server re-validates the path prefix.

**Translations.** `content_translations` now has an integrity trigger (target must belong to the same restaurant) and public visibility only for public entities.
