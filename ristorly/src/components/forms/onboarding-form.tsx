'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Alert } from '@/components/ui/misc';
import { createRestaurantAction } from '@/actions/restaurant';
import { useT } from '@/i18n/client';
import { onboardingSchema, slugify, type OnboardingInput } from '@/lib/validation';

export function OnboardingForm() {
  const { t, err } = useT();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting, dirtyFields } } =
    useForm<OnboardingInput>({ resolver: zodResolver(onboardingSchema), defaultValues: { slug: '' } });

  const nameField = register('name');
  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const r = await createRestaurantAction(values); // redirects on success
    if (r && !r.ok) setError(r.error);
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert kind="error">{err(error)}</Alert>}
      <Input
        label={t('field.restaurantName')}
        error={err(errors.name?.message)}
        {...nameField}
        onChange={(e) => {
          void nameField.onChange(e);
          // Suggest a web address until the owner edits it themselves.
          if (!dirtyFields.slug) setValue('slug', slugify(e.target.value), { shouldValidate: false });
        }}
      />
      <Input label={t('field.slug')} hint={t('field.slugHint')} error={err(errors.slug?.message)} {...register('slug')} />
      <Input label={t('field.phoneOptional')} type="tel" inputMode="tel" autoComplete="tel" error={err(errors.phone?.message)} {...register('phone')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('field.cityOptional')} error={err(errors.city?.message)} {...register('city')} />
        <Input label={t('field.mainBranchOptional')} placeholder={t('field.mainBranchPlaceholder')} error={err(errors.branchName?.message)} {...register('branchName')} />
      </div>
      <Input label={t('field.addressOptional')} error={err(errors.address?.message)} {...register('address')} />
      <Button type="submit" loading={isSubmitting} className="w-full">{t('onboarding.submit')}</Button>
    </form>
  );
}
