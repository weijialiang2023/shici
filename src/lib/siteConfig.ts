import { isIosNativeApp } from './nativeBridge';

export const SITE_DOMAIN = (import.meta.env.VITE_SITE_DOMAIN || 'shici-7ma.pages.dev').trim();
export const SITE_ORIGIN = (import.meta.env.VITE_SITE_ORIGIN || `https://${SITE_DOMAIN}`)
  .trim()
  .replace(/\/+$/, '');
export const IOS_BUNDLE_ID = 'com.shici.ios';
export const IOS_APP_STORE_URL = (import.meta.env.VITE_IOS_APP_STORE_URL || '').trim();

export type LegalPageName = 'privacy' | 'terms' | 'support';

export function getLegalPageUrl(
  page: LegalPageName,
  options?: { isIos?: boolean; baseUrl?: string; siteOrigin?: string }
): string {
  const isIos = options?.isIos ?? isIosNativeApp();
  const origin = (options?.siteOrigin ?? SITE_ORIGIN).replace(/\/+$/, '');
  if (isIos) {
    return `${origin}/legal/${page}.html`;
  }
  const baseUrl = options?.baseUrl ?? (import.meta.env.BASE_URL || '/');
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}legal/${page}.html`;
}

export interface RouteLocationLike {
  hash?: string;
  search?: string;
}

export function shouldEnterAppImmediately(
  locationLike: RouteLocationLike | undefined = typeof window !== 'undefined' ? window.location : undefined,
  isNative = false,
  isStandalone = false
): boolean {
  if (isNative || isStandalone) return true;
  if (!locationLike) return false;

  const hash = (locationLike.hash || '').trim();
  if (hash === '#app' || hash.startsWith('#app/') || hash.startsWith('#app?')) {
    return true;
  }

  const lowerHash = hash.toLowerCase();
  if (
    lowerHash.includes('access_token=') ||
    lowerHash.includes('error_code=') ||
    lowerHash.includes('error=') ||
    lowerHash.includes('type=signup') ||
    lowerHash.includes('type=recovery')
  ) {
    return true;
  }

  const search = (locationLike.search || '').trim();
  if (search) {
    try {
      const params = new URLSearchParams(search);
      if (params.get('app') === '1') return true;
    } catch {
      // ignore malformed query string
    }
  }

  return false;
}
