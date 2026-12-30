const THEME_STORAGE_KEY = 'family_budget_kz_theme_v1';

export function loadSavedTheme(): 'dark' | 'light' {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // ignore
  }
  return 'dark';
}

export function saveThemePreference(theme: 'dark' | 'light') {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(
    nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function hapticLight() {
  try {
    navigator.vibrate?.(10);
  } catch {
    // ignore
  }
}

export function hapticMedium() {
  try {
    navigator.vibrate?.(18);
  } catch {
    // ignore
  }
}

export function openExternalUrl(url: string) {
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function normalizePhoneDigits(raw: string): string {
  let digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('8')) {
    digits = '7' + digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith('7')) {
    digits = '7' + digits;
  }
  return digits;
}

export function formatPhoneDisplay(raw: string): string {
  const d = normalizePhoneDigits(raw);
  if (d.length === 11 && d.startsWith('7')) {
    return `+7 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}`;
  }
  if (!d) return '';
  return '+' + d;
}

export function getAppBaseUrl(settingsWebUrl?: string): string {
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return window.location.origin + window.location.pathname;
  }
  return (settingsWebUrl || '').trim();
}

export function extractGasDeployId(apiUrl: string): string {
  const m = (apiUrl || '').trim().match(/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]{20,})\/exec/i);
  return m ? m[1] : '';
}

export function buildGasUrlFromId(deployId: string): string {
  const clean = (deployId || '').trim();
  if (!/^[A-Za-z0-9_-]{20,}$/.test(clean)) return '';
  return `https://script.google.com/macros/s/${clean}/exec`;
}

export function buildMemberInviteLink(
  apiUrl: string,
  token: string,
  settingsWebUrl?: string
): string {
  const base = getAppBaseUrl(settingsWebUrl).replace(/\?.*$/, '');
  if (!base || !token) return '';

  const envApi = (import.meta.env.VITE_API_URL || '').trim();
  const cleanApi = (apiUrl || '').trim();

  // Если URL Apps Script уже зашит в сборке GitHub Pages (VITE_API_URL) — делаем ультракороткую ссылку ?t=...
  if (envApi && (!cleanApi || envApi === cleanApi)) {
    return `${base}?t=${encodeURIComponent(token)}`;
  }

  // Иначе передаём только короткий ID развёртывания (?s=...&t=...) без длинного URL-кодирования
  const deployId = extractGasDeployId(cleanApi);
  if (deployId) {
    return `${base}?s=${encodeURIComponent(deployId)}&t=${encodeURIComponent(token)}`;
  }

  if (!cleanApi) return '';
  return `${base}?api=${encodeURIComponent(cleanApi)}&t=${encodeURIComponent(token)}`;
}

export function buildWhatsAppUrl(text: string, phone?: string): string {
  const cleanPhone = phone ? normalizePhoneDigits(phone) : '';
  const encodedText = encodeURIComponent(text);
  if (cleanPhone.length >= 10) {
    return `https://wa.me/${cleanPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
