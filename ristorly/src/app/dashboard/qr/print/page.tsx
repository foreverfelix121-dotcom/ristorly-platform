import { notFound } from 'next/navigation';
import { PrintButton } from '@/components/qr/print-button';
import { requirePermission } from '@/lib/auth/context';
import { loadQrTargets } from '@/lib/qr-targets';
import { qrSvg } from '@/lib/qr.server';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('qr.print') });

/** A5-friendly table-card / window-sticker layout; browser print dialog -> paper or PDF. */
export default async function QrPrintPage({ searchParams }: { searchParams: { target?: string } }) {
  const tenant = await requirePermission('qr.manage');
  const { t } = getT();
  const found = (await loadQrTargets(tenant)).find((x) => x.key === (searchParams.target ?? 'restaurant'));
  if (!found) notFound();
  const svg = await qrSvg(found.url);

  return (
    <div className="mx-auto max-w-md p-4 print:max-w-none print:p-0">
      <div className="mb-4 print:hidden"><PrintButton /></div>
      <section className="flex flex-col items-center rounded-lg border border-line bg-white p-8 text-center print:min-h-screen print:justify-center print:rounded-none print:border-0">
        <h1 className="text-2xl font-semibold text-ink">{tenant.restaurant.name}</h1>
        {found.label && <p className="mt-1 text-muted">{found.label}</p>}
        <div className="my-6 w-64 max-w-full" role="img" aria-label={t('qr.alt', { name: found.label ?? tenant.restaurant.name })} dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-lg font-medium text-ink">{t('qr.scanToView')}</p>
        <p className="mt-2 break-all text-xs text-muted">{found.url}</p>
        <p className="mt-6 text-[10px] uppercase tracking-widest text-gold-dark">Ristorly</p>
      </section>
    </div>
  );
}
