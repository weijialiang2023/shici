import type { ThemePreference } from '../types/vocab';
import { syncNativeStatusBar } from './nativeBridge';

export function applyTheme(preference: ThemePreference): void {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const resolved = preference === 'system' ? (prefersDark ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#121417' : '#f6f5f1');
  syncNativeStatusBar(resolved);
  try {
    localStorage.setItem('shici.theme.v2', preference);
  } catch {
    // ignore storage errors
  }
}
