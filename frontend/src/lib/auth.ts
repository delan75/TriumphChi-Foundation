import { Locale } from './i18n';
import type { AuthResponse, AuthUser } from './api';

const AUTH_TOKEN_KEYS = ['auth_token', 'token'] as const;
const AUTH_EXPIRES_AT_KEY = 'auth_token_expires_at';
const AUTH_AUTHENTICATED_KEY = 'triumphchi.authenticated';
const AUTH_USER_META_KEY = 'triumphchi.user_meta';
const LEGACY_AUTH_USER_KEY = 'triumphchi.user';

export const AUTH_SESSION_UPDATED_EVENT = 'triumphchi:auth-session-updated';
export const AUTH_SESSION_EXPIRED_EVENT = 'triumphchi:auth-session-expired';

interface StoredUserMeta {
  preferred_locale?: string;
  roles?: string[];
  permissions?: string[];
  must_reset_password?: boolean;
}

let inMemoryAuthUser: AuthUser | null = null;
let sessionExpiryActive = false;

function dispatchAuthEvent(eventName: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(new CustomEvent(eventName));
}

function projectUserMeta(user: AuthUser | null | undefined): StoredUserMeta | null {
  if (!user || typeof user !== 'object') {
    return null;
  }

  return {
    preferred_locale:
      typeof user.preferred_locale === 'string' ? user.preferred_locale : undefined,
    roles: Array.isArray(user.roles)
      ? user.roles.filter((item): item is string => typeof item === 'string')
      : undefined,
    permissions: Array.isArray(user.permissions)
      ? user.permissions.filter((item): item is string => typeof item === 'string')
      : undefined,
    must_reset_password: Boolean(user.must_reset_password),
  };
}

function persistUserMeta(user: AuthUser | null | undefined): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem(LEGACY_AUTH_USER_KEY);

  const meta = projectUserMeta(user);
  if (!meta) {
    window.localStorage.removeItem(AUTH_USER_META_KEY);
    return;
  }

  window.localStorage.setItem(AUTH_USER_META_KEY, JSON.stringify(meta));
}

export function isSessionExpiryActive(): boolean {
  return sessionExpiryActive;
}

export function clearSessionExpiryState(): void {
  sessionExpiryActive = false;
}

export function notifySessionExpired(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  if (sessionExpiryActive) {
    return false;
  }

  sessionExpiryActive = true;
  clearAuthSession({ preserveExpiryState: true });
  dispatchAuthEvent(AUTH_SESSION_EXPIRED_EVENT);
  return true;
}

export function isAuthenticated(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    const hasToken = AUTH_TOKEN_KEYS.some((key) => {
      const token = window.localStorage.getItem(key);
      return typeof token === 'string' && token.length > 0;
    });

    if (!hasToken) {
      return false;
    }

    const expiresAt = window.localStorage.getItem(AUTH_EXPIRES_AT_KEY);

    if (!expiresAt) {
      return true;
    }

    const expiresAtTime = Date.parse(expiresAt);

    return Number.isFinite(expiresAtTime) && expiresAtTime > Date.now();
  } catch {
    return false;
  }
}

export function storeAuthSession(response: AuthResponse): boolean {
  if (typeof window === 'undefined' || !response.token?.access_token) {
    return false;
  }

  sessionExpiryActive = false;
  inMemoryAuthUser = response.user ?? null;

  window.localStorage.setItem(AUTH_AUTHENTICATED_KEY, 'true');
  persistUserMeta(response.user);
  window.localStorage.setItem('auth_token', response.token.access_token);

  if (response.token.expires_at) {
    window.localStorage.setItem(AUTH_EXPIRES_AT_KEY, response.token.expires_at);
  } else {
    window.localStorage.removeItem(AUTH_EXPIRES_AT_KEY);
  }

  dispatchAuthEvent(AUTH_SESSION_UPDATED_EVENT);
  return true;
}

export function storeAuthUser(user: AuthUser | null): void {
  if (typeof window === 'undefined') {
    return;
  }

  inMemoryAuthUser = user;
  persistUserMeta(user);
  dispatchAuthEvent(AUTH_SESSION_UPDATED_EVENT);
}

export function clearAuthSession(options?: { preserveExpiryState?: boolean }): void {
  if (typeof window === 'undefined') {
    return;
  }

  if (!options?.preserveExpiryState) {
    sessionExpiryActive = false;
  }

  inMemoryAuthUser = null;

  window.localStorage.removeItem(AUTH_AUTHENTICATED_KEY);
  window.localStorage.removeItem(AUTH_USER_META_KEY);
  window.localStorage.removeItem(LEGACY_AUTH_USER_KEY);
  window.localStorage.removeItem('auth_token');
  window.localStorage.removeItem('token');
  window.localStorage.removeItem(AUTH_EXPIRES_AT_KEY);

  dispatchAuthEvent(AUTH_SESSION_UPDATED_EVENT);
}

export function readStoredAuthUser(): AuthUser | null {
  if (typeof window === 'undefined') {
    return null;
  }

  if (inMemoryAuthUser) {
    return inMemoryAuthUser;
  }

  try {
    const payload = window.localStorage.getItem(AUTH_USER_META_KEY);

    if (!payload) {
      return null;
    }

    const parsed = JSON.parse(payload) as StoredUserMeta | null;

    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    return {
      id: 0,
      name: '',
      email: '',
      preferred_locale: parsed.preferred_locale ?? 'en',
      roles: parsed.roles,
      permissions: parsed.permissions,
      must_reset_password: Boolean(parsed.must_reset_password),
    };
  } catch {
    return null;
  }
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
