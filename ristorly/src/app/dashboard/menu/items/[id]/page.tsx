import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, PageHeader } from '@/components/ui/misc';
import { ItemForm } from '@/components/forms/item-form';
import { TranslationsForm } from '@/components/forms/translations-form';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { minorToInput } from '@/lib/money';
import { loadEntityTranslations } from '@/lib/translations-load';
import { getT, pageTitle } from '@/i18n/server';
import type { MenuItem, MenuOption } from '@/types/db';

export const generateMetadata = () => ({ title: pageTitle('menu.editItem') });

export default async function EditItemPage({ params }: { params: { id: string } }) {
  const { restaurant } = await requirePermission('menu.manage');
  const { t } = getT();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const db = createClient();
  const [itemRes, catsRes, varRes, addRes] = await Promise.all([
    db.from('menu_items').select('id,restaurant_id,category_id,name,description,price_amount,currency_code,image_path,is_available,unavailable_until,is_published,is_featured,is_popular,sort_order,archived_at').eq('id', params.id).eq('restaurant_id', restaurant.id).is('archived_at', null).maybeSingle(),
    db.from('menu_categories').select('id,name').eq('restaurant_id', restaurant.id).is('deleted_at', null).order('sort_order'),
    db.from('menu_item_variants').select('id,item_id,name,price_amount,is_available,sort_order').eq('item_id', params.id).eq('restaurant_id', restaurant.id).is('deleted_at', null).order('sort_order'),
    db.from('menu_item_addons').select('id,item_id,name,price_amount,is_available,sort_order').eq('item_id', params.id).eq('restaurant_id', restaurant.id).is('deleted_at', null).order('sort_order'),
  ]);
  const item = itemRes.data as MenuItem | null;
  if (!item) notFound();
  const toRow = (o: MenuOption) => ({ id: o.id, name: o.name, price: minorToInput(o.price_amount, item.currency_code), isAvailable: o.is_available });
  const tr = await loadEntityTranslations(restaurant.id, 'menu_item', item.id, restaurant.default_locale);

  return (
    <>
      <PageHeader title={t('menu.editItem')} action={<Link href="/dashboard/menu" className="text-sm text-gold-dark hover:underline">{t('menu.backToMenu')}</Link>} />
      <div className="grid max-w-2xl gap-6">
        <ItemForm
          restaurantId={restaurant.id}
          categories={(catsRes.data ?? []) as { id: string; name: string }[]}
          defaults={{
            id: item.id, categoryId: item.category_id, name: item.name, description: item.description ?? '',
            price: minorToInput(item.price_amount, item.currency_code), currency: item.currency_code as 'UGX', imagePath: item.image_path,
            isPublished: item.is_published, isFeatured: item.is_featured, isPopular: item.is_popular,
            variants: ((varRes.data ?? []) as MenuOption[]).map(toRow), addons: ((addRes.data ?? []) as MenuOption[]).map(toRow),
          }}
        />
        <Card>
          <h2 className="font-semibold">{t('settings.translationsTitle')}</h2>
          <p className="mb-4 mt-1 text-sm text-muted">{t('menu.translationsIntro')}</p>
          <TranslationsForm entityType="menu_item" entityId={item.id} locales={tr.locales} initial={tr.initial} nameLabel={t('menu.itemName')} />
        </Card>
      </div>
    </>
  );
}
