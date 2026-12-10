import { NextResponse, type NextRequest } from 'next/server';
import { getTenant } from '@/lib/auth/context';
import { can } from '@/lib/permissions';
import { loadQrTargets } from '@/lib/qr-targets';
import { qrPng, qrSvg } from '@/lib/qr.server';

export async function GET(request: NextRequest) {
  const tenant = await getTenant();
  if (!tenant) return new NextResponse('Unauthorized', { status: 401 });
  if (!can(tenant.role, 'qr.manage')) return new NextResponse('Forbidden', { status: 403 });

  const target = request.nextUrl.searchParams.get('target') ?? 'restaurant';
  const format = request.nextUrl.searchParams.get('format') === 'svg' ? 'svg' : 'png';
  // Only targets that belong to the caller's own restaurant exist in this list.
  const found = (await loadQrTargets(tenant)).find((x) => x.key === target);
  if (!found) return new NextResponse('Not found', { status: 404 });

  const name = `${tenant.restaurant.slug}${found.label ? `-${found.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''}-qr.${format}`;
  const headers = { 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'private, no-store' };
  if (format === 'svg') return new NextResponse(await qrSvg(found.url), { headers: { ...headers, 'Content-Type': 'image/svg+xml' } });
  return new NextResponse(new Uint8Array(await qrPng(found.url)), { headers: { ...headers, 'Content-Type': 'image/png' } });
}
