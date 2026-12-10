import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock, MapPin, MessageCircle, Phone } from 'lucide-react';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { ItemCard } from '@/components/storefront/item-card';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/misc';
import { loadStorefront } from '@/lib/storefront';
import { DAYS, dayLabel, getOpenStatus } from '@/lib/hours';
import { publicImageUrl } from '@/lib/images';
import { pickTranslation } from '@/i18n/content';
import { getT } from '@/i18n/server';

type Props = { params: { slug: string }; searchParams: { b?: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadStorefront(params.slug);
  if (!data) return { title: 'Ristorly', robots: { index: false } };
  const { locale } = getT();
  const { restaurant: r, translations } = data;
  const name = pickTranslation(translations, 'restaurant', r.id, 'name', locale, r.name);
  const description = pickTranslation(translations, 'restaurant', r.id, 'description', locale, r.description ?? '');
  const cover = publicImageUrl(r.cover_path);
  return {
    title: name,
    description: description || undefined,
    robots: r.is_published ? undefined : { index: false, follow: false },
    openGraph: { title: name, description: description || undefined, images: cover ? [cover] : undefined },
  };
}

export default async function StorefrontPage({ params, searchParams }: Props) {
  const data = await loadStorefront(params.slug);
  if (!data) notFound();
  const { t, locale } = getT();
  const { restaurant: r, branches, categories, items, variants, addons, translations } = data;
  const tr = (type: string, id: string, field: 'name' | 'description', fallback: string) => pickTranslation(translations, type, id, field, locale, fallback);

  const name = tr('restaurant', r.id, 'name', r.name);
  const description = r.description ? tr('restaurant', r.id, 'description', r.description) : '';
  const logo = publicImageUrl(r.logo_path);
  const cover = publicImageUrl(r.cover_path);
  const status = getOpenStatus(r.opening_hours, r.timezone);
  // Branch-specific QR: ?b=<token>. Unknown/rotated tokens simply show the restaurant normally.
  const focus = branches.find((b) => b.qr_token === searchParams.b);
  const orderedBranches = focus ? [focus, ...branches.filter((b) => b.id !== focus.id)] : branches;
  const phone = focus?.phone ?? r.phone;
  const waDigits = r.whatsapp_number?.replace(/\D/g, '');
  const mapsFor = (b: { latitude: number | null; longitude: number | null }) =>
    b.latitude !== null && b.longitude !== null ? `https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}` : null;
  const grouped = categories.map((c) => ({ c, rows: items.filter((i) => i.category_id === c.id) })).filter((g) => g.rows.length > 0);
  const featured = items.filter((i) => i.is_featured);

  const btn = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium hover:bg-canvas';

  return (
    <div className="mx-auto max-w-3xl pb-16">
      {!r.is_published && <div className="p-3"><Alert kind="info">{t('store.previewBanner')}</Alert></div>}
      <header className="relative">
        <div className="h-40 w-full bg-gold-soft sm:h-56">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
        </div>
        <div className="absolute right-3 top-3 rounded bg-surface/90 backdrop-blur"><LanguageSwitcher /></div>
        <div className="px-4">
          <div className="-mt-8 flex items-end gap-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface text-xl font-semibold text-gold-dark">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}
            </div>
          </div>
          <h1 className="mt-3 text-2xl font-semibold">{name}</h1>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {status.state === 'open' && <Badge tone="success">{t('store.openNow')} · {t('store.closesAt', { time: status.closesAt })}</Badge>}
            {status.state === 'closed' && <Badge tone="danger">{t('store.closedNow')}{status.opensAt ? ` · ${t('store.opensAt', { day: dayLabel(status.opensAt.day, locale, 'short'), time: status.opensAt.time })}` : ''}</Badge>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {waDigits && (
              <a className={btn} href={`https://wa.me/${waDigits}?text=${encodeURIComponent(t('store.whatsappHello', { name }))}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-4 w-4 text-success" aria-hidden />{t('store.whatsappCta')}
              </a>
            )}
            {phone && <a className={btn} href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Phone className="h-4 w-4" aria-hidden />{t('store.call')}</a>}
            {focus && mapsFor(focus) && <a className={btn} href={mapsFor(focus)!} target="_blank" rel="noopener noreferrer"><MapPin className="h-4 w-4" aria-hidden />{t('store.directions')}</a>}
          </div>
        </div>
      </header>

      {focus && <div className="mx-4 mt-4"><Alert kind="info">{t('store.viewingBranch', { branch: focus.name })}</Alert></div>}

      {grouped.length > 0 && (
        <nav aria-label={t('store.categories')} className="sticky top-0 z-20 mt-4 overflow-x-auto border-y border-line bg-surface/95 px-4 py-2 backdrop-blur">
          <ul className="flex gap-2 whitespace-nowrap">
            {grouped.map(({ c }) => (
              <li key={c.id}><a href={`#cat-${c.id}`} className="inline-flex min-h-9 items-center rounded-full border border-line px-3 text-sm hover:bg-canvas">{tr('menu_category', c.id, 'name', c.name)}</a></li>
            ))}
          </ul>
        </nav>
      )}

      <main className="px-4">
        {grouped.length === 0 ? (
          <div className="mt-6"><EmptyState title={t('store.noMenuTitle')}>{t('store.noMenuBody')}</EmptyState></div>
        ) : (
          <>
            {featured.length > 0 && (
              <section aria-labelledby="featured" className="mt-6">
                <h2 id="featured" className="text-lg font-semibold">{t('menu.featured')}</h2>
                <ul className="divide-y divide-line">
                  {featured.map((i) => <ItemCard key={`f-${i.id}`} item={i} variants={variants.filter((v) => v.item_id === i.id)} addons={addons.filter((a) => a.item_id === i.id)} translations={translations} locale={locale} t={t} />)}
                </ul>
              </section>
            )}
            {grouped.map(({ c, rows }) => (
              <section key={c.id} id={`cat-${c.id}`} aria-labelledby={`h-${c.id}`} className="mt-8 scroll-mt-16">
                <h2 id={`h-${c.id}`} className="text-lg font-semibold">{tr('menu_category', c.id, 'name', c.name)}</h2>
                {c.description && <p className="text-sm text-muted">{tr('menu_category', c.id, 'description', c.description)}</p>}
                <ul className="divide-y divide-line">
                  {rows.map((i) => <ItemCard key={i.id} item={i} variants={variants.filter((v) => v.item_id === i.id)} addons={addons.filter((a) => a.item_id === i.id)} translations={translations} locale={locale} t={t} />)}
                </ul>
              </section>
            ))}
          </>
        )}

        <section className="mt-10 grid gap-4 sm:grid-cols-2" aria-label={t('store.info')}>
          {r.opening_hours && Object.keys(r.opening_hours).length > 0 && (
            <Card>
              <h2 className="mb-2 flex items-center gap-2 font-semibold"><Clock className="h-4 w-4" aria-hidden />{t('store.hours')}</h2>
              <dl className="space-y-1 text-sm">
                {DAYS.map((d) => {
                  const slots = r.opening_hours?.[d] ?? [];
                  return (
                    <div key={d} className="flex justify-between gap-3">
                      <dt className="text-muted">{dayLabel(d, locale)}</dt>
                      <dd>{slots.length ? slots.map((s) => `${s.open}–${s.close}`).join(', ') : t('store.closed')}</dd>
                    </div>
                  );
                })}
              </dl>
            </Card>
          )}
          {orderedBranches.length > 0 && (
            <Card>
              <h2 className="mb-2 flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4" aria-hidden />{t('store.locations')}</h2>
              <ul className="space-y-3 text-sm">
                {orderedBranches.map((b) => {
                  const link = mapsFor(b);
                  return (
                    <li key={b.id}>
                      <p className="font-medium">{b.name}</p>
                      <p className="text-muted">{[b.address_line, b.city].filter(Boolean).join(', ') || '—'}</p>
                      {b.phone && <p><a className="text-gold-dark hover:underline" href={`tel:${b.phone.replace(/[^\d+]/g, '')}`}>{b.phone}</a></p>}
                      {link && <a className="text-gold-dark hover:underline" href={link} target="_blank" rel="noopener noreferrer">{t('store.directions')}</a>}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </section>
        <p className="mt-10 text-center text-xs text-muted">{t('store.poweredBy')}</p>
      </main>
    </div>
  );
}
