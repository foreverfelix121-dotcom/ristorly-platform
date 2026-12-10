import { Card, PageHeader } from '@/components/ui/misc';
import { SettingsForm } from '@/components/forms/settings-form';
import { TranslationsForm } from '@/components/forms/translations-form';
import { StorefrontForm } from '@/components/forms/storefront-form';
import { DAYS } from '@/lib/hours';
import { getPublicEnv } from '@/lib/env';
import { storefrontUrl } from '@/lib/qr-url';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { LOCALES, isLocale, type Locale } from '@/i18n/config';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('nav.settings') });

export default async function SettingsPage() {
  const { restaurant } = await requirePermission('restaurant.update');
  const { t } = getT();

  const rows = await createClient()
    .from('content_translations')
    .select('field,locale,value')
    .eq('restaurant_id', restaurant.id)
    .eq('entity_type', 'restaurant')
    .eq('entity_id', restaurant.id);

  // Translatable languages = every supported language except the one the base fields are written in.
  const locales: Locale[] = LOCALES.filter((l) => l !== restaurant.default_locale);
  const initial: Record<string, { name: string; description: string }> = {};
  for (const l of locales) initial[l] = { name: '', description: '' };
  for (const r of (rows.data ?? []) as { field: string; locale: string; value: string }[]) {
    if (isLocale(r.locale) && initial[r.locale] && (r.field === 'name' || r.field === 'description')) initial[r.locale]![r.field] = r.value;
  }

  const hours = restaurant.opening_hours ?? {};
  const hoursDefaults = Object.fromEntries(
    DAYS.map((d) => {
      const first = hours[d]?.[0];
      const configured = d in hours;
      return [d, { closed: configured && !first, open: first?.open ?? '09:00', close: first?.close ?? '21:00' }];
    }),
  ) as Record<(typeof DAYS)[number], { closed: boolean; open: string; close: string }>;

  return (
    <>
      <PageHeader title={t('nav.settings')} description={t('settings.intro')} />
      <div className="grid max-w-2xl gap-6">
        <Card>
          <dl className="mb-5 grid gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-muted">{t('settings.slug')}</dt><dd className="font-medium">{restaurant.slug}</dd></div>
            <div><dt className="text-muted">{t('settings.currency')}</dt><dd className="font-medium">{restaurant.currency_code}</dd></div>
            <div><dt className="text-muted">{t('settings.timezone')}</dt><dd className="font-medium">{restaurant.timezone}</dd></div>
          </dl>
          <SettingsForm defaults={{ name: restaurant.name, phone: restaurant.phone ?? '', email: restaurant.email ?? '', description: restaurant.description ?? '' }} />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">{t('store.settingsTitle')}</h2>
          <StorefrontForm
            restaurantId={restaurant.id}
            publicUrl={storefrontUrl(getPublicEnv().NEXT_PUBLIC_SITE_URL, restaurant.slug)}
            defaults={{ isPublished: restaurant.is_published, whatsapp: restaurant.whatsapp_number ?? '', logoPath: restaurant.logo_path, coverPath: restaurant.cover_path, hours: hoursDefaults }}
          />
        </Card>
        <Card>
          <h2 className="font-semibold">{t('settings.translationsTitle')}</h2>
          <p className="mb-4 mt-1 text-sm text-muted">{t('settings.translationsIntro')}</p>
          <TranslationsForm entityType="restaurant" entityId={restaurant.id} locales={locales} initial={initial} />
        </Card>
      </div>
    </>
  );
}
