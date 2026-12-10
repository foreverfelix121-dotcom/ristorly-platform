'use client';

import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/misc';
import { useT } from '@/i18n/client';

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useT();
  return (
    <div className="space-y-3">
      <Alert kind="error">{t('err.pageLoad')}</Alert>
      <Button variant="secondary" onClick={reset}>{t('common.tryAgain')}</Button>
    </div>
  );
}
