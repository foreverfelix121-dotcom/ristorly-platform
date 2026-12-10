'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Feedback } from '@/components/forms/auth-forms';
import { createBranchAction } from '@/actions/restaurant';
import { useT } from '@/i18n/client';
import { branchSchema, type ActionResult, type BranchInput } from '@/lib/validation';

export function BranchForm() {
  const { t, err } = useT();
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } =
    useForm<BranchInput>({ resolver: zodResolver(branchSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    const r = await createBranchAction(values);
    setResult(r);
    if (r.ok) { reset(); router.refresh(); }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Feedback result={result} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('field.branchName')} error={err(errors.name?.message)} {...register('name')} />
        <Input label={t('field.phoneOptional')} type="tel" inputMode="tel" error={err(errors.phone?.message)} {...register('phone')} />
        <Input label={t('field.addressOptional')} error={err(errors.addressLine?.message)} {...register('addressLine')} />
        <Input label={t('field.cityOptional')} error={err(errors.city?.message)} {...register('city')} />
        <Input label={t('field.latitudeOptional')} inputMode="decimal" placeholder="0.347596" error={err(errors.latitude?.message)} {...register('latitude')} />
        <Input label={t('field.longitudeOptional')} inputMode="decimal" placeholder="32.582520" error={err(errors.longitude?.message)} {...register('longitude')} />
      </div>
      <Button type="submit" loading={isSubmitting}>{t('branches.add')}</Button>
    </form>
  );
}
