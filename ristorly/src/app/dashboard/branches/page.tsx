import { Badge, Card, EmptyState, PageHeader } from '@/components/ui/misc';
import { BranchForm } from '@/components/forms/branch-form';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { can } from '@/lib/permissions';
import { getT, pageTitle } from '@/i18n/server';
import type { Branch } from '@/types/db';

export const generateMetadata = () => ({ title: pageTitle('nav.branches') });

export default async function BranchesPage() {
  const { restaurant, role } = await requirePermission('branch.view');
  const { t } = getT();
  const { data, error } = await createClient()
    .from('branches')
    .select('id,name,address_line,city,phone,latitude,longitude,is_primary')
    .eq('restaurant_id', restaurant.id)
    .is('deleted_at', null)
    .order('is_primary', { ascending: false })
    .order('name');
  const branches = (data ?? []) as Branch[];

  return (
    <>
      <PageHeader title={t('nav.branches')} description={t('branches.intro')} />
      {error ? (
        <EmptyState title={t('branches.loadError')}>{t('err.refreshHint')}</EmptyState>
      ) : branches.length === 0 ? (
        <EmptyState title={t('branches.emptyTitle')}>{t('branches.emptyBody')}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">{t('branches.colBranch')}</th>
                <th className="px-4 py-2 font-medium">{t('branches.colLocation')}</th>
                <th className="px-4 py-2 font-medium">{t('branches.colPhone')}</th>
                <th className="px-4 py-2 font-medium">{t('branches.colMap')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {branches.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-medium">{b.name} {b.is_primary && <Badge tone="gold">{t('branches.main')}</Badge>}</td>
                  <td className="px-4 py-3 text-muted">{[b.address_line, b.city].filter(Boolean).join(', ') || '—'}</td>
                  <td className="px-4 py-3 text-muted">{b.phone ?? '—'}</td>
                  <td className="px-4 py-3">{b.latitude !== null && b.longitude !== null ? <Badge tone="success">{t('branches.mapSet')}</Badge> : <Badge>{t('branches.mapNotSet')}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {can(role, 'branch.manage') && (
        <Card className="mt-6">
          <h2 className="mb-4 font-semibold">{t('branches.addTitle')}</h2>
          <BranchForm />
        </Card>
      )}
    </>
  );
}
