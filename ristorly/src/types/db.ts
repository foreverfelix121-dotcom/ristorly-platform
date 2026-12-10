import type { Role } from '@/lib/permissions';

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended' | 'closed';
  currency_code: string;
  country_code: string;
  timezone: string;
  phone: string | null;
  email: string | null;
  description: string | null;
  default_locale: string;
  is_published: boolean;
  whatsapp_number: string | null;
  opening_hours: Record<string, { open: string; close: string }[]> | null;
  logo_path: string | null;
  cover_path: string | null;
}

export interface Branch {
  id: string;
  restaurant_id: string;
  name: string;
  address_line: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  is_primary: boolean;
  qr_token?: string;
  deleted_at: string | null;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  price_amount: number | null;
  currency_code: string;
  features: Record<string, boolean>;
  limits: Record<string, number>;
  sort_order: number;
}

export interface Subscription {
  status: 'trialing' | 'active' | 'past_due' | 'grace' | 'expired' | 'canceled';
  trial_ends_at: string | null;
  current_period_end: string | null;
  plans: Pick<Plan, 'name' | 'code' | 'price_amount' | 'currency_code'> | null;
}

export interface MemberRow {
  id: string;
  role: Role;
  is_active: boolean;
  branch_id: string | null;
  created_at: string;
  profiles: { full_name: string | null; email: string | null; phone: string | null } | null;
}

export interface MenuCategory {
  id: string; restaurant_id: string; name: string; description: string | null;
  sort_order: number; is_visible: boolean; deleted_at: string | null;
}
export interface MenuItem {
  id: string; restaurant_id: string; category_id: string; name: string; description: string | null;
  price_amount: number; currency_code: string; image_path: string | null;
  is_available: boolean; unavailable_until: string | null; is_published: boolean;
  is_featured: boolean; is_popular: boolean; sort_order: number; archived_at: string | null;
}
export interface MenuOption {
  id: string; item_id: string; name: string; price_amount: number; is_available: boolean; sort_order: number;
}
