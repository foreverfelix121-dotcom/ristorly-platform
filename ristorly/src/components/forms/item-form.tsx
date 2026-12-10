'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFieldArray, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/field';
import { Card } from '@/components/ui/misc';
import { Feedback } from '@/components/forms/auth-forms';
import { ImageUploader } from '@/components/forms/image-uploader';
import { saveItemAction, archiveItemAction } from '@/actions/menu';
import { CURRENCIES } from '@/lib/money';
import { itemSchema, type ItemInput } from '@/lib/menu-validation';
import { useT } from '@/i18n/client';
import type { ActionResult } from '@/lib/validation';

interface Props {
  restaurantId: string;
  categories: { id: string; name: string }[];
  defaults: ItemInput;
}

export function ItemForm({ restaurantId, categories, defaults }: Props) {
  const { t, err } = useT();
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, control, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<ItemInput>({
    resolver: zodResolver(itemSchema) as unknown as Resolver<ItemInput>,
    defaultValues: defaults,
  });
  const variants = useFieldArray({ control, name: 'variants' });
  const addons = useFieldArray({ control, name: 'addons' });
  const isEdit = Boolean(defaults.id);
  const currency = watch('currency');

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    const r = await saveItemAction(values);
    setResult(r);
    if (r.ok) {
      if (!isEdit && r.id) router.replace(`/dashboard/menu/items/${r.id}`);
      else router.refresh();
    }
  });

  async function onArchive() {
    if (!defaults.id || !window.confirm(t('menu.confirmArchive'))) return;
    const r = await archiveItemAction(defaults.id);
    if (r.ok) router.push('/dashboard/menu'); else setResult(r);
  }

  const optionRows = (kind: 'variants' | 'addons') => {
    const arr = kind === 'variants' ? variants : addons;
    const errs = errors[kind];
    return (
      <div className="space-y-3">
        {arr.fields.map((f, i) => (
          <div key={f.id} className="grid items-start gap-3 rounded border border-line p-3 sm:grid-cols-[1fr_9rem_auto]">
            <Input label={t('menu.optionName')} error={err(errs?.[i]?.name?.message)} {...register(`${kind}.${i}.name` as const)} />
            <Input label={t('menu.priceIn', { currency })} inputMode="decimal" error={err(errs?.[i]?.price?.message)} {...register(`${kind}.${i}.price` as const)} />
            <div className="flex items-end gap-3 sm:h-full sm:pt-6">
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#16856B]" {...register(`${kind}.${i}.isAvailable` as const)} />{t('menu.available')}</label>
              <Button variant="ghost" onClick={() => arr.remove(i)} aria-label={t('menu.removeOption')}><Trash2 className="h-4 w-4" aria-hidden /></Button>
            </div>
          </div>
        ))}
        <Button variant="secondary" onClick={() => arr.append({ id: '', name: '', price: '', isAvailable: true })}>
          <Plus className="h-4 w-4" aria-hidden /> {kind === 'variants' ? t('menu.addVariant') : t('menu.addAddon')}
        </Button>
      </div>
    );
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <Feedback result={result} />
      <Card>
        <div className="space-y-4">
          <ImageUploader restaurantId={restaurantId} folder="items" label={t('menu.photo')} value={watch('imagePath')}
            onChange={(p) => setValue('imagePath', p, { shouldDirty: true })} maxDim={1000} />
          <Input label={t('menu.itemName')} error={err(errors.name?.message)} {...register('name')} />
          <Textarea label={t('field.description')} error={err(errors.description?.message)} {...register('description')} />
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="category" className="mb-1 block text-sm font-medium">{t('menu.category')}</label>
              <select id="category" className="block w-full rounded border border-line bg-surface px-3 py-2 text-sm" {...register('categoryId')}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {errors.categoryId && <p role="alert" className="mt-1 text-xs text-danger">{err(errors.categoryId.message)}</p>}
            </div>
            <Input label={t('menu.price')} inputMode="decimal" error={err(errors.price?.message)} {...register('price')} />
            <div>
              <label htmlFor="currency" className="mb-1 block text-sm font-medium">{t('menu.currency')}</label>
              <select id="currency" className="block w-full rounded border border-line bg-surface px-3 py-2 text-sm" {...register('currency')}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#16856B]" {...register('isPublished')} />{t('menu.showOnPublic')}</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#16856B]" {...register('isPopular')} />{t('menu.popular')}</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#16856B]" {...register('isFeatured')} />{t('menu.featured')}</label>
          </div>
        </div>
      </Card>
      <Card>
        <h2 className="font-semibold">{t('menu.variantsTitle')}</h2>
        <p className="mb-3 mt-1 text-sm text-muted">{t('menu.variantsHint')}</p>
        {optionRows('variants')}
      </Card>
      <Card>
        <h2 className="font-semibold">{t('menu.addonsTitle')}</h2>
        <p className="mb-3 mt-1 text-sm text-muted">{t('menu.addonsHint')}</p>
        {optionRows('addons')}
      </Card>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={isSubmitting}>{isEdit ? t('common.saveChanges') : t('menu.addItem')}</Button>
        {isEdit && <Button variant="secondary" onClick={onArchive}>{t('menu.archive')}</Button>}
      </div>
    </form>
  );
}
