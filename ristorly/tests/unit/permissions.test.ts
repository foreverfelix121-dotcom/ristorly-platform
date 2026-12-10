import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLES, can, isRole } from '@/lib/permissions';

describe('permission matrix', () => {
  it('owner holds every permission', () => {
    for (const p of PERMISSIONS) expect(can('owner', p)).toBe(true);
  });

  it('manager cannot manage subscription or team', () => {
    expect(can('manager', 'subscription.manage')).toBe(false);
    expect(can('manager', 'team.manage')).toBe(false);
    expect(can('manager', 'restaurant.update')).toBe(true);
  });

  it('kitchen staff cannot touch billing, settings, payments or customers', () => {
    for (const p of ['subscription.view', 'subscription.manage', 'restaurant.update', 'payments.manage', 'customers.view', 'team.view'] as const) {
      expect(can('kitchen', p)).toBe(false);
    }
    expect(can('kitchen', 'kitchen.view')).toBe(true);
  });

  it('only owner and manager can view the subscription (matches RLS)', () => {
    const allowed = ROLES.filter((r) => can(r, 'subscription.view'));
    expect(allowed).toEqual(['owner', 'manager']);
  });

  it('missing or unknown roles get nothing', () => {
    expect(can(null, 'dashboard.view')).toBe(false);
    expect(can(undefined, 'dashboard.view')).toBe(false);
    expect(isRole('superuser')).toBe(false);
    expect(isRole('waiter')).toBe(true);
  });
});
