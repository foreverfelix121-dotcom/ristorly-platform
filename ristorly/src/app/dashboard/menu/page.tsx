import Link from 'next/link';
import { Star, Flame, EyeOff } from 'lucide-react';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui/misc';
import { CategoryForm } from '@/components/forms/category-form';
import { ArchiveButton, ItemQuickActions, MoveButtons } from '@/components/menu/item-actions';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { can } from '@/lib/permissions';
import { isItemAvailable } from '@/lib/availability';
import { formatMoney } from '@/lib/utils';
import { publicImageUrl } from '@/lib/images';
import { getT, pageTitle } from '@/i18n/server';
import type { MenuCategory, MenuItem } from '@/types/db';

export const generateMetadata = () => ({ title: pageTitle('nav.menu') });

export default async function MenuPage() {
  const { restaurant, role } = await requirePermission('menu.view');
  const { t, locale } = getT();
  const manage = can(role, 'menu.manage');
  const db = createClient();
  const [cats, items] = await Promise.all([
    db.from('menu_categories').select('id,restaurant_id,name,description,sort_order,is_visible,deleted_at').eq('restaurant_id', restaurant.id).is('deleted_at', null).order('sort_order').order('created_at'),
    db.from('menu_items').select('id,restaurant_id,category_id,name,description,price_amount,currency_code,image_path,is_available,unavailable_until,is_published,is_featured,is_popular,sort_order,archived_at').eq('restaurant_id', restaurant.id).is('archived_at', null).order('sort_order').order('created_at'),
  ]);
  const categories = (cats.data ?? []) as MenuCategory[];
  const all = (items.data ?? []) as MenuItem[];
  const now = new Date();

  return (
    <>
      <PageHeader
        title={t('nav.menu')}
        description={t('menu.intro')}
        action={manage && categories.length > 0 ? <Link href="/dashboard/menu/items/new" className="inline-flex min-h-10 items-center rounded bg-success px-4 text-sm font-medium text-white hover:bg-[#126f58]">{t('menu.addItem')}</Link> : undefined}
      />
      {(cats.error || items.error) && <EmptyState title={t('menu.loadError')}>{t('err.refreshHint')}</EmptyState>}

      {!cats.error && categories.length === 0 && (
        <EmptyState title={t('menu.emptyTitle')}>{manage ? t('menu.emptyBody') : t('menu.emptyViewer')}</EmptyState>
      )}

      <div className="space-y-6">
        {categories.map((c, ci) => {
          const rows = all.filter((i) => i.category_id === c.id);
          return (
            <Card key={c.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{c.name} {!c.is_visible && <Badge>{t('menu.hidden')}</Badge>}</h2>
                  {c.description && <p className="text-sm text-muted">{c.description}</p>}
                </div>
                {manage && (
                  <div className="flex items-center gap-1">
                    <MoveButtons kind="category" id={c.id} first={ci === 0} last={ci === categories.length - 1} />
                    <Link href={`/dashboard/menu/categories/${c.id}`} className="rounded px-2 py-2 text-sm text-gold-dark hover:bg-gold-soft">{t('menu.editCategory')}</Link>
                  </div>
                )}
              </div>
              {rows.length === 0 ? (
                <p className="mt-3 text-sm text-muted">{t('menu.categoryEmpty')}</p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {rows.map((i, ri) => {
                    const available = isItemAvailable(i, now);
                    const state = !i.is_available ? 'off' : i.unavailable_until && new Date(i.unavailable_until) > now ? 'today' : 'available';
                    const img = publicImageUrl(i.image_path);
                    return (
                      <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded bg-canvas">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {img && <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="truncate font-medium">{i.name}</p>
                          <p className="text-sm text-muted">{formatMoney(i.price_amount, i.currency_code, locale)}</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {!available && <Badge tone="danger">{t('menu.unavailable')}</Badge>}
                            {!i.is_published && <Badge><EyeOff className="mr-1 h-3 w-3" aria-hidden />{t('menu.hidden')}</Badge>}
                            {i.is_popular && <Badge tone="gold"><Flame className="mr-1 h-3 w-3" aria-hidden />{t('menu.popular')}</Badge>}
                            {i.is_featured && <Badge tone="gold"><Star className="mr-1 h-3 w-3" aria-hidden />{t('menu.featured')}</Badge>}
                          </div>
                        </div>
                        {manage && (
                          <div className="flex flex-wrap items-center gap-2">
                            <ItemQuickActions id={i.id} state={state} published={i.is_published} />
                            <MoveButtons kind="item" id={i.id} categoryId={c.id} first={ri === 0} last={ri === rows.length - 1} />
                            <Link href={`/dashboard/menu/items/${i.id}`} className="rounded px-2 py-2 text-sm text-gold-dark hover:bg-gold-soft">{t('menu.edit')}</Link>
                            <ArchiveButton id={i.id} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })}
      </div>

      {manage && (
        <Card className="mt-6 max-w-xl">
          <h2 className="mb-4 font-semibold">{t('menu.addCategoryTitle')}</h2>
          <CategoryForm />
        </Card>
      )}
    </>
  );
}
