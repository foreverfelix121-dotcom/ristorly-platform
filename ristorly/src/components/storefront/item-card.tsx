import { Flame, Star } from 'lucide-react';
import { Badge } from '@/components/ui/misc';
import { isItemAvailable } from '@/lib/availability';
import { publicImageUrl } from '@/lib/images';
import { formatMoney, cn } from '@/lib/utils';
import { pickTranslation, type ContentTranslation } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import type { Translator } from '@/i18n/translate';
import type { MenuItem, MenuOption } from '@/types/db';

export function ItemCard({ item, variants, addons, translations, locale, t }: {
  item: MenuItem; variants: MenuOption[]; addons: MenuOption[];
  translations: ContentTranslation[]; locale: Locale; t: Translator['t'];
}) {
  const tr = (type: string, id: string, field: 'name' | 'description', fallback: string) => pickTranslation(translations, type, id, field, locale, fallback);
  const available = isItemAvailable(item);
  const img = publicImageUrl(item.image_path);
  const money = (n: number) => formatMoney(n, item.currency_code, locale);
  const description = item.description ? tr('menu_item', item.id, 'description', item.description) : '';

  return (
    <li className={cn('flex gap-3 py-4', !available && 'opacity-60')}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="font-medium">{tr('menu_item', item.id, 'name', item.name)}</h3>
          {item.is_popular && <Badge tone="gold"><Flame className="mr-1 h-3 w-3" aria-hidden />{t('menu.popular')}</Badge>}
          {item.is_featured && <Badge tone="gold"><Star className="mr-1 h-3 w-3" aria-hidden />{t('menu.featured')}</Badge>}
          {!available && <Badge tone="danger">{t('store.unavailable')}</Badge>}
        </div>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        <p className="mt-1 text-sm font-semibold">{money(item.price_amount)}</p>
        {variants.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-sm" aria-label={t('store.options')}>
            {variants.map((v) => (
              <li key={v.id} className={cn('flex justify-between gap-3', !v.is_available && 'text-muted line-through')}>
                <span>{tr('menu_item_variant', v.id, 'name', v.name)}</span><span>{money(v.price_amount)}</span>
              </li>
            ))}
          </ul>
        )}
        {addons.length > 0 && (
          <div className="mt-2 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{t('store.addons')}</p>
            <ul className="space-y-0.5">
              {addons.map((a) => (
                <li key={a.id} className={cn('flex justify-between gap-3', !a.is_available && 'text-muted line-through')}>
                  <span>{tr('menu_item_addon', a.id, 'name', a.name)}</span><span>+{money(a.price_amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" width={96} height={96} loading="lazy" decoding="async" className="h-24 w-24 shrink-0 rounded-lg object-cover" />
      )}
    </li>
  );
}
