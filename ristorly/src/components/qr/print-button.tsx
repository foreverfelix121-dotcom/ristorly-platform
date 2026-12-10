'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';

export function PrintButton() {
  const { t } = useT();
  return <Button onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />{t('qr.print')}</Button>;
}
