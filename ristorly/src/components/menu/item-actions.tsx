'use client';

import { useTransition, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { archiveItemAction, moveCategoryAction, moveItemAction, setItemAvailabilityAction, toggleItemFlagAction } from '@/actions/menu';
import { useT } from '@/i18n/client';
import { Alert } from '@/components/ui/misc';

function useRun() {
  const router = useRouter();
  const { err } = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(err(r.error) ?? null);
      router.refresh();
    });
  return { run, pending, error };
}

export function MoveButtons({ kind, id, categoryId, first, last }: { kind: 'category' | 'item'; id: string; categoryId?: string; first: boolean; last: boolean }) {
  const { t } = useT();
  const { run, pending } = useRun();
  const move = (dir: 'up' | 'down') => run(() => (kind === 'category' ? moveCategoryAction(id, dir) : moveItemAction(id, categoryId!, dir)));
  const cls = 'flex h-9 w-9 items-center justify-center rounded text-muted hover:bg-line/60 hover:text-ink disabled:opacity-30';
  return (
    <div className="flex">
      <button type="button" className={cls} disabled={pending || first} onClick={() => move('up')} aria-label={t('menu.moveUp')}><ArrowUp className="h-4 w-4" aria-hidden /></button>
      <button type="button" className={cls} disabled={pending || last} onClick={() => move('down')} aria-label={t('menu.moveDown')}><ArrowDown className="h-4 w-4" aria-hidden /></button>
    </div>
  );
}

export function ItemQuickActions({ id, state, published }: { id: string; state: 'available' | 'today' | 'off'; published: boolean }) {
  const { t } = useT();
  const { run, pending, error } = useRun();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`avail-${id}`}>{t('menu.availability')}</label>
      <select id={`avail-${id}`} value={state} disabled={pending} onChange={(e) => run(() => setItemAvailabilityAction(id, e.target.value as 'available' | 'today' | 'off'))}
        className="h-9 rounded border border-line bg-surface px-2 text-xs">
        <option value="available">{t('menu.availableNow')}</option>
        <option value="today">{t('menu.soldOutToday')}</option>
        <option value="off">{t('menu.unavailableUntilOn')}</option>
      </select>
      <button type="button" disabled={pending} onClick={() => run(() => toggleItemFlagAction(id, 'is_published', !published))}
        className="h-9 rounded border border-line px-2 text-xs hover:bg-canvas">{published ? t('menu.hideFromPublic') : t('menu.showOnPublicShort')}</button>
      {error && <Alert kind="error">{error}</Alert>}
    </div>
  );
}

export function ArchiveButton({ id }: { id: string }) {
  const { t } = useT();
  const { run, pending } = useRun();
  return (
    <button type="button" disabled={pending} className="h-9 rounded px-2 text-xs text-danger hover:bg-danger-soft"
      onClick={() => window.confirm(t('menu.confirmArchive')) && run(() => archiveItemAction(id))}>{t('menu.archive')}</button>
  );
}
