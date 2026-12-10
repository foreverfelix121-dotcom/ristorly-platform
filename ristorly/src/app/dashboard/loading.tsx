import { getT } from '@/i18n/server';

export default function Loading() {
  const { t } = getT();
  return (
    <div aria-busy="true" aria-label={t('common.loading')} className="space-y-4">
      <div className="skeleton h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="skeleton h-24" /><div className="skeleton h-24" /><div className="skeleton h-24" />
      </div>
      <div className="skeleton h-40" />
    </div>
  );
}
