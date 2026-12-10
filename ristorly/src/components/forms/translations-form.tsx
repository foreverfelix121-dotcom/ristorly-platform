'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/field';
import { Feedback } from '@/components/forms/auth-forms';
import { saveTranslationsAction, type SaveTranslationsInput } from '@/actions/translations';
import { LOCALE_META, type Locale } from '@/i18n/config';
import { useT } from '@/i18n/client';
import type { ActionResult } from '@/lib/validation';

type Values = Record<string, { name: string; description: string }>;

/** Owner-written translations; nothing is machine-translated. Blank = fall back to the default language. */
export function TranslationsForm({ entityType, entityId, locales, initial, nameLabel }: {
  entityType: SaveTranslationsInput['entityType'];
  entityId: string;
  locales: Locale[];
  initial: Values;
  nameLabel?: string;
}) {
  const { t } = useT();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, formState: { isSubmitting, isDirty } } = useForm<Values>({ defaultValues: initial });

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    setResult(await saveTranslationsAction({ entityType, entityId, values: values as SaveTranslationsInput['values'] }));
  });

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Feedback result={result} />
      {locales.map((code) => (
        <fieldset key={code} className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">
            {LOCALE_META[code].nativeName}{LOCALE_META[code].reviewed ? '' : ` · ${t('lang.needsReview')}`}
          </legend>
          <Input label={nameLabel ?? t('field.restaurantName')} maxLength={120} {...register(`${code}.name`)} />
          <Textarea label={t('field.description')} maxLength={1000} {...register(`${code}.description`)} />
        </fieldset>
      ))}
      <Button type="submit" loading={isSubmitting} disabled={!isDirty}>{t('common.saveChanges')}</Button>
    </form>
  );
}
