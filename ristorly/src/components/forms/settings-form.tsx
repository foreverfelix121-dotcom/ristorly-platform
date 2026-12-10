'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/field';
import { Feedback } from '@/components/forms/auth-forms';
import { updateRestaurantAction } from '@/actions/restaurant';
import { useT } from '@/i18n/client';
import { restaurantSettingsSchema, type ActionResult, type RestaurantSettingsInput } from '@/lib/validation';

export function SettingsForm({ defaults }: { defaults: RestaurantSettingsInput }) {
  const { t, err } = useT();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty } } =
    useForm<RestaurantSettingsInput>({ resolver: zodResolver(restaurantSettingsSchema), defaultValues: defaults });

  const onSubmit = handleSubmit(async (values) => { setResult(null); setResult(await updateRestaurantAction(values)); });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Feedback result={result} />
      <Input label={t('field.restaurantName')} error={err(errors.name?.message)} {...register('name')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('field.phone')} type="tel" inputMode="tel" error={err(errors.phone?.message)} {...register('phone')} />
        <Input label={t('field.contactEmail')} type="email" inputMode="email" error={err(errors.email?.message)} {...register('email')} />
      </div>
      <Textarea label={t('field.description')} hint={t('field.descriptionHint')} error={err(errors.description?.message)} {...register('description')} />
      <Button type="submit" loading={isSubmitting} disabled={!isDirty}>{t('common.saveChanges')}</Button>
    </form>
  );
}
