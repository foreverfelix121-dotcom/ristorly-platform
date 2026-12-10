'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { IMAGE_BUCKET, publicImageUrl } from '@/lib/images';
import { useT } from '@/i18n/client';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

/** Downscale on the phone before upload: faster on slow networks and keeps files well under the 2 MB limit. */
async function shrink(file: File, maxDim: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const toBlob = (type: string, q: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, q));
  const webp = await toBlob('image/webp', 0.82);
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await toBlob('image/jpeg', 0.85);
  if (!jpeg) throw new Error('encode');
  return jpeg;
}

interface Props {
  restaurantId: string;
  folder: 'items' | 'branding';
  value: string | null | undefined;
  onChange: (path: string | null) => void;
  label: string;
  maxDim?: number;
}

export function ImageUploader({ restaurantId, folder, value, onChange, label, maxDim = 1200 }: Props) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = publicImageUrl(value);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) return setError(t('img.notImage'));
    setBusy(true);
    try {
      const blob = await shrink(file, maxDim);
      if (blob.size > MAX_UPLOAD_BYTES) return setError(t('img.tooBig'));
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      // The first path segment (restaurant id) is what storage RLS checks; the server re-validates it on save.
      const path = `${restaurantId}/${folder}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await createClient().storage.from(IMAGE_BUCKET).upload(path, blob, { contentType: blob.type, upsert: false });
      if (upErr) return setError(t('img.failed'));
      onChange(path);
    } catch {
      setError(t('img.failed'));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium">{label}</p>
      <div className="flex items-center gap-3">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-canvas">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-6 w-6 text-muted" aria-hidden />}
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/*" className="sr-only" id={`up-${folder}-${label}`} onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button variant="secondary" loading={busy} onClick={() => input.current?.click()}>
            {busy ? t('img.uploading') : url ? t('img.change') : t('img.choose')}
          </Button>
          {url && !busy && (
            <Button variant="ghost" onClick={() => onChange(null)} aria-label={t('img.remove')}>
              <Trash2 className="h-4 w-4" aria-hidden /> {t('img.remove')}
            </Button>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
