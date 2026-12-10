import Link from 'next/link';
import { Card, EmptyState, PageHeader } from '@/components/ui/misc';
import { ItemForm } from '@/components/forms/item-form';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { isCurrency } from '@/lib/money';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('menu.addItem') });

export default async function NewItemPage({ searchParams }: { searchParams: { category?: string } }) {
  const { restaurant } = await requirePermission('menu.manage');
  const { t } = getT();
  const { data } = await createClient().from('menu_categories').select('id,name').eq('restaurant_id', restaurant.id).is('deleted_at', null).order('sort_order');
  const categories = (data ?? []) as { id: string; name: string }[];
  const currency = isCurrency(restaurant.currency_code) ? restaurant.currency_code : 'UGX';

  return (
    <>
      <PageHeader title={t('menu.addItem')} action={<Link href="/dashboard/menu" className="text-sm text-gold-dark hover:underline">{t('menu.backToMenu')}</Link>} />
      {categories.length === 0 ? (
        <EmptyState title={t('menu.needCategoryTitle')}>{t('menu.needCategoryBody')}</EmptyState>
      ) : (
        <div className="max-w-2xl">
          <ItemForm
            restaurantId={restaurant.id}
            categories={categories}
            defaults={{
              id: '', categoryId: categories.find((c) => c.id === searchParams.category)?.id ?? categories[0]!.id, name: '', description: '',
              price: '', currency, imagePath: null, isPublished: true, isFeatured: false, isPopular: false, variants: [], addons: [],
            }}
          />
        </div>
      )}
    </>
  );
}
