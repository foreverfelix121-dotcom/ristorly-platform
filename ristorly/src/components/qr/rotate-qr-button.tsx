'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { rotateBranchQrAction } from '@/actions/storefront';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/forms/auth-forms';
import { useT } from '@/i18n/client';
import type { ActionResult } from '@/lib/validation';

export function RotateQrButton({ branchId }: { branchId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <div className="space-y-2">
      <Button variant="ghost" loading={pending} onClick={() => {
        if (!window.confirm(t('qr.confirmRegenerate'))) return;
        start(async () => { setResult(await rotateBranchQrAction(branchId)); router.refresh(); });
      }}>{t('qr.regenerate')}</Button>
      <Feedback result={result} />
    </div>
  );
}
