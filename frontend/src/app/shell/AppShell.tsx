import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useParams } from 'react-router-dom';
import {
  AUTH_SESSION_UPDATED_EVENT,
  isAuthenticated,
  isSessionExpiryActive,
  PASSWORD_RESET_REQUIRED_EVENT,
  readStoredAuthUser,
  SESSION_EXPIRED_EVENT,
} from '../../lib/auth';
import { isLocale, Locale } from '../../lib/i18n';
import { PublicHeader } from './PublicHeader';
import { PublicFooter } from './PublicFooter';
import { PageLoading } from '../../components/ui/PageLoading';

const StaffShell = lazy(() =>
  import('./StaffShell').then((module) => ({ default: module.StaffShell })),
);

export function AppShell() {
  const { locale = 'en' } = useParams();
  const activeLocale = isLocale(locale) ? locale : 'en';
  const location = useLocation();
  const isStaffRoute = location.pathname.startsWith(`/${activeLocale}/staff`);
  const [sessionState, setSessionState] = useState(() => ({
    authenticated: isAuthenticated(),
    expiring: isSessionExpiryActive(),
    mustResetPassword: Boolean(readStoredAuthUser()?.must_reset_password),
  }));

  useEffect(() => {
    const syncState = () => {
      setSessionState({
        authenticated: isAuthenticated(),
        expiring: isSessionExpiryActive(),
        mustResetPassword: Boolean(readStoredAuthUser()?.must_reset_password),
      });
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, syncState);
    window.addEventListener(PASSWORD_RESET_REQUIRED_EVENT, syncState);
    window.addEventListener(AUTH_SESSION_UPDATED_EVENT, syncState);

    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, syncState);
      window.removeEventListener(PASSWORD_RESET_REQUIRED_EVENT, syncState);
      window.removeEventListener(AUTH_SESSION_UPDATED_EVENT, syncState);
    };
  }, []);

  if (!isStaffRoute) {
    return (
      <div className="min-h-dvh bg-ink-50 text-ink-900">
        <PublicHeader locale={activeLocale as Locale} />
        <main id="main-content" className="min-w-0">
          <Outlet />
        </main>
        <PublicFooter locale={activeLocale as Locale} />
      </div>
    );
  }

  if (!sessionState.authenticated || sessionState.expiring || sessionState.mustResetPassword) {
    return (
      <Suspense fallback={<PageLoading />}>
        <Outlet />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<PageLoading />}>
      <StaffShell />
    </Suspense>
  );
}
