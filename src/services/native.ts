import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function triggerHaptic(enabled: boolean, kind: 'light' | 'medium' = 'light'): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativePlatform()) {
      await Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'medium' ? 14 : 8);
    }
  } catch {
    // Ignore unsupported haptic environments
  }
}

export async function syncNativeChrome(isDark: boolean): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: isDark ? '#111317' : '#f7f7f4' });
    }
  } catch {
    // Ignore if unavailable
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await SplashScreen.hide();
  } catch {
    // Ignore if unavailable
  }
}

/**
 * Downloads/exports a text file across web, iOS, and Android:
 * - On native iOS/Android: writes to Cache and opens the OS share sheet
 * - On web/PWA: triggers a clean Blob download
 */
export async function exportTextFile(filename: string, content: string, mimeType: string): Promise<void> {
  if (isNativePlatform()) {
    try {
      const result = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: filename,
        url: result.uri,
        dialogTitle: `Export ${filename}`,
      });
      return;
    } catch {
      // Fall through to web share/download if native plugin fails
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareOrCopyText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (isNativePlatform()) {
      await Share.share({ title, text, dialogTitle: title });
      return 'shared';
    }
  } catch {
    // fall through
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok ? 'copied' : 'failed';
  } catch {
    return 'failed';
  }
}
