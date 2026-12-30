import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { isNativeApp } from './lib/nativeBridge';
import { shouldEnterAppImmediately } from './lib/siteConfig';
import { trackProductEvent } from './lib/telemetry';
import { LandingPage } from './pages/LandingPage';

const LazyApp = lazy(() => import('./App').then((m) => ({ default: m.App })));

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const matchStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
    const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    return matchStandalone || iosStandalone;
  } catch {
    return false;
  }
}

export function Root() {
  const native = isNativeApp();
  const [mode, setMode] = useState<'landing' | 'app'>(() =>
    shouldEnterAppImmediately(
      typeof window !== 'undefined' ? window.location : undefined,
      native,
      isStandaloneDisplay()
    )
      ? 'app'
      : 'landing'
  );

  useEffect(() => {
    const syncFromHash = () => {
      if (
        shouldEnterAppImmediately(window.location, isNativeApp(), isStandaloneDisplay())
      ) {
        setMode('app');
      } else {
        setMode('landing');
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const enterApp = useCallback(() => {
    trackProductEvent('app_enter');
    if (typeof window !== 'undefined' && window.location.hash !== '#app') {
      window.location.hash = '#app';
    }
    setMode('app');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const backToLanding = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    setMode('landing');
  }, []);

  if (mode === 'landing' && !native) {
    return <LandingPage onEnterApp={enterApp} />;
  }

  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--ink-soft)]"
        >
          <span className="inline-flex items-center gap-2.5">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
            <span>正在打开拾词…</span>
          </span>
        </div>
      }
    >
      <LazyApp onBackToLanding={!native ? backToLanding : undefined} />
    </Suspense>
  );
}
