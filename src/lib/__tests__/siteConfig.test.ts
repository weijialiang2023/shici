import { describe, expect, it } from 'vitest';
import {
  getEdgeTtsUrl,
  getLegalPageUrl,
  shouldEnterAppImmediately,
  SITE_ORIGIN
} from '../siteConfig';

describe('siteConfig helpers', () => {
  it('resolves legal page URLs for web sub-path, web root, and iOS native app', () => {
    expect(getLegalPageUrl('privacy', { isIos: true, siteOrigin: 'https://shici-7ma.pages.dev' })).toBe(
      'https://shici-7ma.pages.dev/legal/privacy.html'
    );
    expect(getLegalPageUrl('terms', { isIos: false, baseUrl: '/shici/' })).toBe(
      '/shici/legal/terms.html'
    );
    expect(getLegalPageUrl('support', { isIos: false, baseUrl: '/' })).toBe(
      '/legal/support.html'
    );
    expect(getLegalPageUrl('privacy', { isIos: false, baseUrl: '/shici' })).toBe(
      '/shici/legal/privacy.html'
    );
    expect(SITE_ORIGIN).toBe('https://shici-7ma.pages.dev');
  });

  it('shows landing page on plain web root and enters app immediately on native/PWA/hash/auth', () => {
    expect(shouldEnterAppImmediately({ hash: '', search: '' }, false, false)).toBe(false);
    expect(shouldEnterAppImmediately({ hash: '#features', search: '' }, false, false)).toBe(false);
    expect(shouldEnterAppImmediately({ hash: '#ios', search: '' }, false, false)).toBe(false);

    expect(shouldEnterAppImmediately({ hash: '', search: '' }, true, false)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '', search: '' }, false, true)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '#app', search: '' }, false, false)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '#app/today', search: '' }, false, false)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '#app?tab=library', search: '' }, false, false)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '', search: '?app=1' }, false, false)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '#access_token=abc', search: '' }, false, false)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '#error_code=otp_expired', search: '' }, false, false)).toBe(true);
    expect(shouldEnterAppImmediately({ hash: '#type=recovery', search: '' }, false, false)).toBe(true);
  });

  it('resolves Edge TTS URL safely for pages.dev, iOS Capacitor, GitHub Pages, and localhost', () => {
    expect(
      getEdgeTtsUrl(
        { hostname: 'shici-7ma.pages.dev' },
        { siteDomain: 'shici-7ma.pages.dev', siteOrigin: 'https://shici-7ma.pages.dev' }
      )
    ).toBe('/api/tts');

    expect(
      getEdgeTtsUrl(
        { hostname: 'localhost' },
        { siteDomain: 'shici-7ma.pages.dev', siteOrigin: 'https://shici-7ma.pages.dev' }
      )
    ).toBe('');

    expect(
      getEdgeTtsUrl(
        { hostname: '127.0.0.1' },
        { siteDomain: 'shici-7ma.pages.dev', siteOrigin: 'https://shici-7ma.pages.dev' }
      )
    ).toBe('');

    expect(
      getEdgeTtsUrl(
        { hostname: 'weijialiang2023.github.io' },
        { siteDomain: 'shici-7ma.pages.dev', siteOrigin: 'https://shici-7ma.pages.dev' }
      )
    ).toBe('https://shici-7ma.pages.dev/api/tts');

    expect(
      getEdgeTtsUrl(
        { hostname: '' },
        { siteDomain: 'shici-7ma.pages.dev', siteOrigin: 'https://shici-7ma.pages.dev' }
      )
    ).toBe('https://shici-7ma.pages.dev/api/tts');

    expect(
      getEdgeTtsUrl({ hostname: 'shici-7ma.pages.dev' }, { override: '' })
    ).toBe('');
  });
});
