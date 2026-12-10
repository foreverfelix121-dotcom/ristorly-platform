# Database (Phase 1)

```mermaid
erDiagram
  auth_users ||--|| profiles : has
  restaurants ||--o{ branches : has
  restaurants ||--o{ restaurant_members : has
  profiles ||--o{ restaurant_members : joins
  branches ||--o{ restaurant_members : "scopes (optional)"
  restaurants ||--|| subscriptions : has
  plans ||--o{ subscriptions : priced_by
  restaurants ||--o{ audit_logs : records
  auth_users ||--o| platform_admins : "may be"
```

| Table | RLS read | RLS write |
|---|---|---|
| profiles | self + teammates | self (name/phone/avatar) |
| restaurants | members, platform admin | owner/manager (name, phone, email, description, timezone) |
| branches | members with access to that branch | owner/manager (restaurant-wide) |
| restaurant_members | owner/manager: all; others: own row | owner: role/branch/active |
| plans | authenticated (active) | none (migrations/service role) |
| subscriptions | owner/manager | none (service role) |
| audit_logs | owner/manager | none (RPC / service role); append-only |
| platform_admins | self | none |

Conventions: UUID PKs, integer money + `currency_code`, `created_at/updated_at`, soft delete via `deleted_at`, `ON DELETE RESTRICT` on tenant FKs so subscription expiry or admin mistakes never cascade-delete restaurant data.

Phase 2+ tables listed in the product spec (orders, payments, receipts, etc.) are designed in `ARCHITECTURE.md` but intentionally not created yet.


## Phase 2 tables
| Table | Staff read | Staff write | Public (anon) read |
|---|---|---|---|
| menu_categories | any member | owner/manager (restaurant-wide) | visible, not deleted, restaurant public |
| menu_items | any member | owner/manager via `save_menu_item` + limited column updates (availability, flags, publish, archive, order) | published, not archived, visible category |
| menu_item_variants / menu_item_addons | any member | via `save_menu_item` only | parent item public, not deleted |
| content_translations | any member | owner/manager | only for public entities |
Also: `restaurants` gains `is_published, whatsapp_number, opening_hours, logo_path, cover_path`; `branches` gains `qr_token`. Constraints: price 0..1,000,000,000 integer, currency `^[A-Z]{3}$`, image paths must start with the owning restaurant id, composite FKs keep children in the same restaurant.
