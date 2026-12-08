import { useState } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiLogout, type AuthUser } from '../../lib/api';
import { clearAuthSession } from '../../lib/auth';
import type { Locale } from '../../lib/i18n';
import { queryClient } from '../../lib/queryClient';
import { BrandLogo } from '../ui/BrandLogo';
import { LocaleSelector } from '../ui/LocaleSelector';
import { ChangePasswordForm } from './ChangePasswordForm';

interface ForcedPasswordResetScreenProps {
  locale: Locale;
  user: AuthUser | null;
  onCompleted: (updatedUser: AuthUser) => void;
}

const copy = {
  en: {
    eyebrow: 'Security Action Required',
    title: 'Password update required',
    bannerTitle: 'An administrator requires you to set a new password',
    bannerBody:
      'For the security of your account and Foundation records, workspace access is locked until you replace your current password.',
    signedInAs: 'Signed in as',
    signOut: 'Sign out',
  },
  fr: {
    eyebrow: 'Action de sécurité requise',
    title: 'Mise à jour du mot de passe requise',
    bannerTitle: 'Un administrateur vous demande de définir un nouveau mot de passe',
    bannerBody:
      "Pour la sécurité de votre compte et des dossiers de la Fondation, l'accès à l'espace de travail est verrouillé tant que vous n'avez pas modifié votre mot de passe actuel.",
    signedInAs: 'Connecté en tant que',
    signOut: 'Se déconnecter',
  },
} as const;

export function ForcedPasswordResetScreen({
  locale,
  user,
  onCompleted,
}: ForcedPasswordResetScreenProps) {
  const t = copy[locale];
  const navigate = useNavigate();
  const location = useLocation();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await apiLogout();
    } catch {
      // Clear local session regardless.
    } finally {
      clearAuthSession();
      queryClient.clear();
      navigate(`/${locale}/login`, { replace: true });
    }
  };

  return (
    <div className="min-h-dvh bg-ink-50 text-ink-900">
      <header className="border-b border-ink-100 bg-white">
        <div className="mx-auto flex min-h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo as="div" />
            <div>
              <p className="text-sm font-bold text-foundation-900">TriumphChi Foundation</p>
              <p className="text-xs text-ink-500">{t.eyebrow}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LocaleSelector
              locale={locale}
              currentPath={`${location.pathname}${location.search}`}
            />
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 transition hover:bg-ink-50 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <div className="overflow-hidden rounded-xl border border-ink-100 bg-white shadow-lg">
          <div className="border-b border-amber-200 bg-amber-50 p-6">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-800">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-800">
                  {t.eyebrow}
                </p>
                <h1 className="mt-0.5 text-xl font-black text-ink-900">{t.title}</h1>
              </div>
            </div>
            <div className="mt-4 rounded-lg border border-amber-200/80 bg-white/80 p-3.5 text-sm text-amber-950">
              <p className="font-bold">{t.bannerTitle}</p>
              <p className="mt-1 leading-6 text-ink-700">{t.bannerBody}</p>
            </div>
            {user?.email ? (
              <p className="mt-3 text-xs font-semibold text-ink-600">
                {t.signedInAs}: <span className="text-ink-900">{user.email}</span>
              </p>
            ) : null}
          </div>

          <div className="p-6">
            <ChangePasswordForm
              locale={locale}
              mode="forced"
              onSuccess={(updatedUser) => {
                onCompleted(updatedUser);
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
