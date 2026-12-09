import { defaultLocale, isLocale, Locale } from './i18n';

const LOCALE_STORAGE_KEY = 'triumphchi.locale';
const LOCALE_COOKIE_NAME = 'locale';

export interface LocaleRecoveryResult {
  locale: Locale;
  source: 'url' | 'local-storage' | 'cookie' | 'session-storage' | 'browser' | 'default';
}

export function resolveLocale(pathname: string): LocaleRecoveryResult {
  // Check if pathname already has locale
  const pathSegments = pathname.split('/').filter(Boolean);
  const firstSegment = pathSegments[0];

  if (firstSegment && isLocale(firstSegment)) {
    return { locale: firstSegment, source: 'url' };
  }

  // Check persisted browser storage before falling back to browser defaults

  // Try stored locale preference
  const storedLocale = getStoredLocale();
  if (storedLocale) {
    return { locale: storedLocale, source: 'local-storage' };
  }

  // Try cookie
  const cookieLocale = getCookieLocale();
  if (cookieLocale) {
    return { locale: cookieLocale, source: 'cookie' };
  }

  const sessionLocale = getSessionLocale();
  if (sessionLocale) {
    return { locale: sessionLocale, source: 'session-storage' };
  }

  // Try browser language
  const browserLocale = getBrowserLocale();
  if (browserLocale) {
    return { locale: browserLocale, source: 'browser' };
  }

  // Fallback to default
  return { locale: defaultLocale, source: 'default' };
}

export function buildLocalizedPath(
  pathname: string,
  search: string,
  hash: string,
  locale: Locale,
): string {
  const pathSegments = pathname.split('/').filter(Boolean);
  const firstSegment = pathSegments[0];

  // Remove existing locale if present
  if (firstSegment && isLocale(firstSegment)) {
    pathSegments.shift();
  }

  // Build new path
  const newPath = `/${locale}${pathSegments.length ? '/' + pathSegments.join('/') : ''}`;
  return `${newPath}${search}${hash}`;
}

export function storeLocalePreference(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    sessionStorage.setItem(LOCALE_STORAGE_KEY, locale);
    setCookie(LOCALE_COOKIE_NAME, locale, 365);
  } catch {
    // Silent fail
  }
}

function getStoredLocale(): Locale | null {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored && isLocale(stored)) {
      return stored;
    }
  } catch {
    // Silent fail
  }
  return null;
}

function getCookieLocale(): Locale | null {
  try {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const trimmedCookie = cookie.trim();
      const separatorIndex = trimmedCookie.indexOf('=');
      const name = separatorIndex === -1 ? trimmedCookie : trimmedCookie.slice(0, separatorIndex);
      const value = separatorIndex === -1 ? '' : trimmedCookie.slice(separatorIndex + 1);
      if (name === LOCALE_COOKIE_NAME && isLocale(value)) {
        return value;
      }
    }
  } catch {
    // Silent fail
  }
  return null;
}

function getSessionLocale(): Locale | null {
  try {
    const stored = sessionStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored && isLocale(stored)) {
      return stored;
    }
  } catch {
    // Silent fail
  }
  return null;
}

function getBrowserLocale(): Locale | null {
  try {
    const browserLang = navigator.language;
    if (!browserLang) return null;

    const langCode = browserLang.split('-')[0].trim().toLowerCase();
    if (!langCode) return null;

    if (isLocale(langCode)) {
      return langCode;
    }
  } catch {
    // Silent fail
  }
  return null;
}

function setCookie(name: string, value: string, days: number): void {
  try {
    const expires = new Date();
    expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000);
    const secureAttr = window.location.protocol === 'https:' ? ';Secure' : '';
    const encodedName = encodeURIComponent(name);
    const encodedValue = encodeURIComponent(value);
    document.cookie = `${encodedName}=${encodedValue};expires=${expires.toUTCString()};path=/;SameSite=Lax${secureAttr}`;
  } catch {
    // Silent fail
  }
}
