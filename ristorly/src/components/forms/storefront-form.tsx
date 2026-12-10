'use client';

import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Feedback } from '@/components/forms/auth-forms';
import { ImageUploader } from '@/components/forms/image-uploader';
import { updateStorefrontAction } from '@/actions/storefront';
import { storefrontSchema, type StorefrontInput } from '@/lib/menu-validation';
import { DAYS, dayLabel } from '@/lib/hours';
import { useT } from '@/i18n/client';
import type { ActionResult } from '@/lib/validation';

export function StorefrontForm({ restaurantId, defaults, publicUrl }: { restaurantId: string; defaults: StorefrontInput; publicUrl: string }) {
  const { t, err, locale } = useT();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting, isDirty } } = useForm<StorefrontInput>({
    resolver: zodResolver(storefrontSchema) as unknown as Resolver<StorefrontInput>,
    defaultValues: defaults,
  });
  const published = watch('isPublished');
  const onSubmit = handleSubmit(async (v) => { setResult(null); setResult(await updateStorefrontAction(v)); });

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <Feedback result={result} />
      <label className="flex items-start gap-3 rounded border border-line p-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#16856B]" {...register('isPublished')} />
        <span>
          <span className="block font-medium">{t('store.publish')}</span>
          <span className="text-muted">{published ? t('store.publishedHint', { url: publicUrl }) : t('store.unpublishedHint')}</span>
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <ImageUploader restaurantId={restaurantId} folder="branding" label={t('store.logo')} value={watch('logoPath')} maxDim={512}
          onChange={(p) => setValue('logoPath', p, { shouldDirty: true })} />
        <ImageUploader restaurantId={restaurantId} folder="branding" label={t('store.cover')} value={watch('coverPath')} maxDim={1400}
          onChange={(p) => setValue('coverPath', p, { shouldDirty: true })} />
      </div>
      <Input label={t('store.whatsapp')} hint={t('store.whatsappHint')} inputMode="tel" placeholder="+256700000000" error={err(errors.whatsapp?.message)} {...register('whatsapp')} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t('store.hours')}</legend>
        <div className="space-y-2">
          {DAYS.map((d) => (
            <div key={d} className="grid grid-cols-[6rem_1fr] items-center gap-2 sm:grid-cols-[8rem_auto_1fr]">
              <span className="text-sm">{dayLabel(d, locale)}</span>
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#16856B]" {...register(`hours.${d}.closed` as const)} />{t('store.closed')}</label>
              <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                <input type="time" aria-label={`${dayLabel(d, locale)} ${t('store.opens')}`} className="rounded border border-line px-2 py-1.5 text-sm disabled:opacity-40" disabled={watch(`hours.${d}.closed` as const)} {...register(`hours.${d}.open` as const)} />
                <span aria-hidden>–</span>
                <input type="time" aria-label={`${dayLabel(d, locale)} ${t('store.closes')}`} className="rounded border border-line px-2 py-1.5 text-sm disabled:opacity-40" disabled={watch(`hours.${d}.closed` as const)} {...register(`hours.${d}.close` as const)} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{t('store.hoursHint')}</p>
      </fieldset>
      <Button type="submit" loading={isSubmitting} disabled={!isDirty}>{t('common.saveChanges')}</Button>
    </form>
  );
}
