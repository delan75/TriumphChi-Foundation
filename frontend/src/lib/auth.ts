import { Locale } from './i18n';
import type { AuthResponse, AuthUser } from './api';

const LEGACY_STORAGE_KEYS = [
  'auth_token',
  'token',
  'auth_token_expires_at',
  'triumphchi.user',
  'triumphchi.user_meta',
] as const;
const AUTH_AUTHENTICATED_KEY = 'triumphchi.authenticated';

export const AUTH_SESSION_UPDATED_EVENT = 'triumphchi:auth-session-updated';
export const SESSION_EXPIRED_EVENT = 'triumphchi:auth-session-expired';
export const PASSWORD_RESET_REQUIRED_EVENT = 'triumphchi:password-reset-required';

let inMemoryAccessToken: string | null = null;
let inMemoryAuthUser: AuthUser | null = null;
let sessionExpiryActive = false;
let sessionExpiryRedirectTo: string | null = null;

function dispatchAuthEvent<T = undefined>(eventName: string, detail?: T): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(
    detail === undefined ? new CustomEvent(eventName) : new CustomEvent(eventName, { detail }),
  );
}

function clearLegacySensitiveStorage(): void {
  if (typeof window === 'undefined') {
    return;
  }

  for (const key of LEGACY_STORAGE_KEYS) {
    window.localStorage.removeItem(key);
  }
}

export function getInMemoryAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function isSessionExpiryActive(): boolean {
  return sessionExpiryActive;
}

export function getSessionExpiryRedirectTo(): string | null {
  return sessionExpiryRedirectTo;
}

export function resetSessionExpiryState(): void {
  sessionExpiryActive = false;
  sessionExpiryRedirectTo = null;
}

export function notifySessionExpired(redirectTo?: string): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  if (sessionExpiryActive) {
    return false;
  }

  const targetRedirect =
    redirectTo ?? `${window.location.pathname}${window.location.search}${window.location.hash}`;

  sessionExpiryActive = true;
  sessionExpiryRedirectTo = targetRedirect;
  clearAuthSession({ preserveExpiryState: true });
  dispatchAuthEvent(SESSION_EXPIRED_EVENT, { redirectTo: targetRedirect });
  return true;
}

export function notifyPasswordResetRequired(): void {
  if (typeof window === 'undefined') {
    return;
  }

  if (inMemoryAuthUser && !inMemoryAuthUser.must_reset_password) {
    inMemoryAuthUser = {
      ...inMemoryAuthUser,
      must_reset_password: true,
    };
  }

  dispatchAuthEvent(PASSWORD_RESET_REQUIRED_EVENT);
}

export function isAuthenticated(): boolean {
  if (typeof window === 'undefined' || sessionExpiryActive) {
    return false;
  }

  if (inMemoryAccessToken) {
    return true;
  }

  try {
    return window.localStorage.getItem(AUTH_AUTHENTICATED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function storeAuthSession(response: AuthResponse): boolean {
  if (typeof window === 'undefined' || !response.token?.access_token) {
    return false;
  }

  resetSessionExpiryState();
  inMemoryAccessToken = response.token.access_token;
  inMemoryAuthUser = response.user ?? null;

  try {
    clearLegacySensitiveStorage();
    window.localStorage.setItem(AUTH_AUTHENTICATED_KEY, 'true');
  } catch {
    // Ignore storage quota / private mode failures; in-memory session remains active.
  }

  dispatchAuthEvent(AUTH_SESSION_UPDATED_EVENT);
  return true;
}

export function updateStoredAuthUser(user: AuthUser | null): void {
  if (typeof window === 'undefined') {
    return;
  }

  inMemoryAuthUser = user;

  try {
    clearLegacySensitiveStorage();
  } catch {
    // Ignore storage access errors.
  }

  dispatchAuthEvent(AUTH_SESSION_UPDATED_EVENT);
}

export function clearAuthSession(options?: { preserveExpiryState?: boolean }): void {
  if (typeof window === 'undefined') {
    return;
  }

  if (!options?.preserveExpiryState) {
    resetSessionExpiryState();
  }

  inMemoryAccessToken = null;
  inMemoryAuthUser = null;

  try {
    window.localStorage.removeItem(AUTH_AUTHENTICATED_KEY);
    clearLegacySensitiveStorage();
  } catch {
    // Ignore storage access errors.
  }

  if (!options?.preserveExpiryState) {
    dispatchAuthEvent(AUTH_SESSION_UPDATED_EVENT);
  }
}

export function readStoredAuthUser(): AuthUser | null {
  if (typeof window === 'undefined' || !isAuthenticated()) {
    return null;
  }

  return inMemoryAuthUser;
}

export function buildAuthPath(
  locale: Locale,
  page: 'login' | 'register' | 'forgot-password' | 'reset-password' | 'verify-account',
  redirectTo?: string | null,
): string {
  const query = sanitizeRedirectTo(redirectTo);
  return query
    ? `/${locale}/${page}?redirectTo=${encodeURIComponent(query)}`
    : `/${locale}/${page}`;
}

export function resolvePostAuthPath(locale: Locale, redirectTo?: string | null): string {
  const sanitized = sanitizeRedirectTo(redirectTo);

  if (!sanitized) {
    return `/${locale}/staff`;
  }

  const authPagePrefixes = [
    `/${locale}/login`,
    `/${locale}/register`,
    `/${locale}/forgot-password`,
    `/${locale}/reset-password`,
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
  ];

  if (authPagePrefixes.some((prefix) => sanitized.startsWith(prefix))) {
    return `/${locale}/staff`;
  }

  return sanitized;
}

export function sanitizeRedirectTo(redirectTo?: string | null): string | null {
  if (!redirectTo) {
    return null;
  }

  const trimmed = redirectTo.trim();
  if (!trimmed) {
    return null;
  }

  const slashNormalized = trimmed.replace(/\\/g, '/');

  // Reject absolute/protocol-relative URLs (including encoded forms) using URL parsing.
  const candidates = [slashNormalized];
  try {
    const decoded = decodeURIComponent(slashNormalized);
    if (decoded !== slashNormalized) {
      candidates.push(decoded.replace(/\\/g, '/'));
    }
  } catch {
    // Ignore malformed percent-encoding; continue with original input.
  }

  for (const candidate of candidates) {
    if (candidate.startsWith('//')) {
      return null;
    }

    try {
      // If parsing succeeds without a base URL, it's an absolute URL; reject it.
      new URL(candidate);
      return null;
    } catch {
      // Relative URLs throw here; they are handled by normalization below.
    }
  }

  const normalized = (
    slashNormalized.startsWith('/') ? slashNormalized : `/${slashNormalized}`
  ).replace(/\/{2,}/g, '/');

  return isProtectedRedirectPath(normalized) ? normalized : null;
}

function isProtectedRedirectPath(path: string): boolean {
  return /^\/(en|fr)\/staff(\/|$)/.test(path) || /^\/staff(\/|$)/.test(path);
}
