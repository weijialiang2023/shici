import { Capacitor } from '@capacitor/core';

export type HapticKind = 'light' | 'medium' | 'success' | 'warning' | 'error';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isIosNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  } catch {
    return false;
  }
}

export function triggerHaptic(kind: HapticKind = 'light'): void {
  if (!isNativeApp()) return;
  void import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle, NotificationType }) => {
      if (kind === 'success') return Haptics.notification({ type: NotificationType.Success });
      if (kind === 'warning') return Haptics.notification({ type: NotificationType.Warning });
      if (kind === 'error') return Haptics.notification({ type: NotificationType.Error });
      return Haptics.impact({
        style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light
      });
    })
    .catch(() => {
      // ignore haptic unavailability
    });
}

export function syncNativeStatusBar(resolvedTheme: 'light' | 'dark'): void {
  if (!isNativeApp()) return;
  void import('@capacitor/status-bar')
    .then(({ StatusBar, Style }) => {
      return StatusBar.setStyle({
        style: resolvedTheme === 'dark' ? Style.Dark : Style.Light
      });
    })
    .catch(() => {
      // ignore status bar unavailability
    });
}
