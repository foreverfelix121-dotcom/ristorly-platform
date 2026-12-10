import Link from 'next/link';
import { Download, Printer } from 'lucide-react';
import { Alert, Card, EmptyState, PageHeader } from '@/components/ui/misc';
import { RotateQrButton } from '@/components/qr/rotate-qr-button';
import { requirePermission } from '@/lib/auth/context';
import { loadQrTargets } from '@/lib/qr-targets';
import { qrSvg } from '@/lib/qr.server';
import { isCustomerReachable } from '@/lib/qr-url';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('nav.qr') });

export default async function QrPage() {
  const tenant = await requirePermission('qr.manage');
  const { t } = getT();
  const targets = await loadQrTargets(tenant);
  const svgs = await Promise.all(targets.map((x) => qrSvg(x.url)));
  const reachable = targets.every((x) => isCustomerReachable(x.url));

  return (
    <>
      <PageHeader title={t('nav.qr')} description={t('qr.intro')} />
      <div className="mb-4 space-y-3">
        {!tenant.restaurant.is_published && <Alert kind="info">{t('qr.notPublished')}</Alert>}
        {!reachable && <Alert kind="error">{t('qr.localhostWarning')}</Alert>}
        <Alert kind="info">{t('qr.noOrderingYet')}</Alert>
      </div>
      {targets.length === 0 ? <EmptyState title={t('qr.none')} /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {targets.map((x, i) => {
            const q = new URLSearchParams({ target: x.branchId ?? 'restaurant' });
            return (
              <Card key={x.key}>
                <h2 className="font-semibold">{x.label ?? t('qr.restaurantCode')}</h2>
                <p className="mb-3 break-all text-xs text-muted">{x.url}</p>
                <div className="mx-auto w-full max-w-[220px] rounded border border-line bg-white p-2" role="img" aria-label={t('qr.alt', { name: x.label ?? tenant.restaurant.name })} dangerouslySetInnerHTML={{ __html: svgs[i]! }} />
                <div className="mt-4 flex flex-wrap gap-2 text-sm">
                  <a className="inline-flex min-h-9 items-center gap-1 rounded border border-line px-3 hover:bg-canvas" href={`/dashboard/qr/download?${q}&format=png`}><Download className="h-4 w-4" aria-hidden />PNG</a>
                  <a className="inline-flex min-h-9 items-center gap-1 rounded border border-line px-3 hover:bg-canvas" href={`/dashboard/qr/download?${q}&format=svg`}><Download className="h-4 w-4" aria-hidden />SVG</a>
                  <Link className="inline-flex min-h-9 items-center gap-1 rounded border border-line px-3 hover:bg-canvas" href={`/dashboard/qr/print?${q}`} target="_blank"><Printer className="h-4 w-4" aria-hidden />{t('qr.print')}</Link>
                </div>
                {x.branchId && <div className="mt-3"><RotateQrButton branchId={x.branchId} /></div>}
              </Card>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-xs text-muted">{t('qr.regenerateNote')}</p>
    </>
  );
}
