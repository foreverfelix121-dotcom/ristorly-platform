import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, PageHeader } from '@/components/ui/misc';
import { CategoryForm } from '@/components/forms/category-form';
import { TranslationsForm } from '@/components/forms/translations-form';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { loadEntityTranslations } from '@/lib/translations-load';
import { getT, pageTitle } from '@/i18n/server';
import type { MenuCategory } from '@/types/db';

export const generateMetadata = () => ({ title: pageTitle('menu.editCategory') });

export default async function EditCategoryPage({ params }: { params: { id: string } }) {
  const { restaurant } = await requirePermission('menu.manage');
  const { t } = getT();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const { data } = await createClient().from('menu_categories').select('id,restaurant_id,name,description,sort_order,is_visible,deleted_at')
    .eq('id', params.id).eq('restaurant_id', restaurant.id).is('deleted_at', null).maybeSingle();
  const category = data as MenuCategory | null;
  if (!category) notFound();
  const tr = await loadEntityTranslations(restaurant.id, 'menu_category', category.id, restaurant.default_locale);

  return (
    <>
      <PageHeader title={t('menu.editCategory')} action={<Link href="/dashboard/menu" className="text-sm text-gold-dark hover:underline">{t('menu.backToMenu')}</Link>} />
      <div className="grid max-w-2xl gap-6">
        <Card><CategoryForm categoryId={category.id} defaults={{ name: category.name, description: category.description ?? '', isVisible: category.is_visible }} /></Card>
        <Card>
          <h2 className="font-semibold">{t('settings.translationsTitle')}</h2>
          <p className="mb-4 mt-1 text-sm text-muted">{t('menu.translationsIntro')}</p>
          <TranslationsForm entityType="menu_category" entityId={category.id} locales={tr.locales} initial={tr.initial} nameLabel={t('menu.categoryName')} />
        </Card>
      </div>
    </>
  );
}
