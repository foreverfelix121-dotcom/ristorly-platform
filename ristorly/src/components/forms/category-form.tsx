'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/field';
import { Feedback } from '@/components/forms/auth-forms';
import { createCategoryAction, updateCategoryAction, deleteCategoryAction } from '@/actions/menu';
import { categorySchema, type CategoryInput } from '@/lib/menu-validation';
import { useT } from '@/i18n/client';
import type { ActionResult } from '@/lib/validation';

export function CategoryForm({ categoryId, defaults }: { categoryId?: string; defaults?: CategoryInput }) {
  const { t, err } = useT();
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting, isDirty } } = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema) as unknown as Resolver<CategoryInput>,
    defaultValues: defaults ?? { name: '', description: '', isVisible: true },
  });

  const onSubmit = handleSubmit(async (values) => {
    setResult(null);
    const r = categoryId ? await updateCategoryAction(categoryId, values) : await createCategoryAction(values);
    setResult(r);
    if (r.ok) { if (!categoryId) reset(); router.refresh(); }
  });

  async function onDelete() {
    if (!categoryId || !window.confirm(t('menu.confirmDeleteCategory'))) return;
    const r = await deleteCategoryAction(categoryId);
    if (r.ok) router.push('/dashboard/menu'); else setResult(r);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Feedback result={result} />
      <Input label={t('menu.categoryName')} error={err(errors.name?.message)} {...register('name')} />
      <Textarea label={t('field.description')} error={err(errors.description?.message)} {...register('description')} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-[#16856B]" {...register('isVisible')} /> {t('menu.categoryVisible')}
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={isSubmitting} disabled={!!categoryId && !isDirty}>{categoryId ? t('common.saveChanges') : t('menu.addCategory')}</Button>
        {categoryId && <Button variant="secondary" onClick={onDelete}>{t('menu.deleteCategory')}</Button>}
      </div>
    </form>
  );
}
