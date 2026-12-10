/** Canonical public URLs. The restaurant URL never changes; the branch token only selects a branch. */
export function storefrontUrl(siteUrl: string, slug: string, branchToken?: string | null): string {
  const u = new URL(`${siteUrl.replace(/\/+$/, '')}/r/${encodeURIComponent(slug)}`);
  if (branchToken) u.searchParams.set('b', branchToken);
  return u.toString();
}

export function isLocalUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local');
  } catch {
    return true;
  }
}

/** Safe to print on a QR code: https anywhere, or http only for localhost (development). */
export function isValidPublicUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.username || u.password) return false;
    return u.protocol === 'https:' || (u.protocol === 'http:' && isLocalUrl(url));
  } catch {
    return false;
  }
}

/** Customer-reachable? (QR codes pointing at localhost only work on the developer's machine.) */
export const isCustomerReachable = (url: string) => isValidPublicUrl(url) && !isLocalUrl(url);
