import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Root } from './Root';
import { installGlobalErrorMonitor, recordDailyActiveVisit } from './lib/telemetry';
import './index.css';

try {
  installGlobalErrorMonitor();
  recordDailyActiveVisit();
} catch {
  // Non-fatal: telemetry must never block app boot
}

// Ensure returning PWA users automatically reload once when a newer Service Worker takes over
// (never reloads on first-time SW installation when `controller` was initially null).
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadedForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloadedForUpdate) return;
    reloadedForUpdate = true;
    window.location.reload();
  });

  const triggerUpdateCheck = () => {
    if (!navigator.onLine) return;
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => reg?.update())
      .catch(() => {});
  };
  window.addEventListener('load', triggerUpdateCheck, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') triggerUpdateCheck();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
