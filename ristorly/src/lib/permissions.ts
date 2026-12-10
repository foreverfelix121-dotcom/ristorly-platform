// UI/server-action permission matrix. The database (RLS) is the real enforcement layer;
// this module decides what to show and which server actions may even attempt a write.
export const ROLES = ['owner', 'manager', 'cashier', 'waiter', 'kitchen', 'inventory_manager'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'dashboard.view',
  'restaurant.update',
  'branch.view',
  'branch.manage',
  'team.view',
  'team.manage',
  'subscription.view',
  'subscription.manage',
  // Reserved for later phases (matrix defined now so roles are stable):
  'menu.view',
  'menu.manage',
  'qr.manage',
  'orders.manage',
  'kitchen.view',
  'payments.manage',
  'receipts.view',
  'inventory.manage',
  'customers.view',
  'analytics.view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL: readonly Permission[] = PERMISSIONS;

const MATRIX: Record<Role, readonly Permission[]> = {
  owner: ALL,
  manager: ALL.filter((p) => p !== 'subscription.manage' && p !== 'team.manage'),
  cashier: ['dashboard.view', 'branch.view', 'menu.view', 'orders.manage', 'payments.manage', 'receipts.view', 'customers.view'],
  waiter: ['dashboard.view', 'branch.view', 'menu.view', 'orders.manage'],
  kitchen: ['dashboard.view', 'branch.view', 'menu.view', 'kitchen.view'],
  inventory_manager: ['dashboard.view', 'branch.view', 'menu.view', 'inventory.manage'],
};

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return role ? MATRIX[role].includes(permission) : false;
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
