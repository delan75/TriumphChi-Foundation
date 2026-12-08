import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock3, ShieldAlert } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import type { Locale } from '../../lib/i18n';

interface SessionExpiredNoticeProps {
  locale: Locale;
  onProceedToLogin: () => void;
}

const copy = {
  en: {
    eyebrow: 'Session Expired',
    title: 'Your session has expired',
    description:
      'Your authentication session or access token is no longer valid. For your security, please sign in again to continue.',
    countdownPrefix: 'Redirecting to login in',
    secondsSuffix: 's',
    proceedButton: 'Proceed to login now',
  },
  fr: {
    eyebrow: 'Session expirée',
    title: 'Votre session a expiré',
    description:
      "Votre session d'authentification ou votre jeton d'accès n'est plus valide. Pour votre sécurité, veuillez vous reconnecter pour continuer.",
    countdownPrefix: 'Redirection vers la connexion dans',
    secondsSuffix: 's',
    proceedButton: 'Se connecter maintenant',
  },
} as const;

export function SessionExpiredNotice({ locale, onProceedToLogin }: SessionExpiredNoticeProps) {
  const [secondsLeft, setSecondsLeft] = useState(5);
  const proceededRef = useRef(false);
  const t = copy[locale];

  const handleProceed = () => {
    if (proceededRef.current) {
      return;
    }
    proceededRef.current = true;
    onProceedToLogin();
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((current) => {
        if (current <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (secondsLeft === 0 && !proceededRef.current) {
      proceededRef.current = true;
      onProceedToLogin();
    }
  }, [secondsLeft, onProceedToLogin]);

  return (
    <div
      className="fixed inset-0 z-70 grid min-h-dvh place-items-center overflow-y-auto bg-ink-950/75 px-4 py-8 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="session-expired-title"
      aria-describedby="session-expired-description"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-ink-100 bg-white shadow-2xl">
        <div className="border-b border-ink-100 bg-amber-50 px-6 py-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-800">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">
                  {t.eyebrow}
                </p>
                <h2 id="session-expired-title" className="text-lg font-bold text-ink-900">
                  {t.title}
                </h2>
              </div>
            </div>
            <BrandLogo as="div" className="h-9 w-9 rounded-md object-contain" />
          </div>
        </div>

        <div className="space-y-5 p-6">
          <p id="session-expired-description" className="text-sm leading-6 text-ink-600">
            {t.description}
          </p>

          <div
            className="flex items-center justify-between rounded-lg border border-ink-100 bg-ink-50 px-4 py-3"
            aria-live="polite"
          >
            <div className="flex items-center gap-2.5 text-sm font-semibold text-ink-700">
              <Clock3 className="h-4 w-4 text-foundation-600" aria-hidden="true" />
              <span>{t.countdownPrefix}</span>
            </div>
            <span className="inline-flex min-w-12 items-center justify-center rounded-md bg-foundation-600 px-2.5 py-1 text-sm font-black tabular-nums text-white">
              {secondsLeft}
              {t.secondsSuffix}
            </span>
          </div>

          <button
            type="button"
            onClick={handleProceed}
            className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-foundation-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-foundation-900"
          >
            <span>{t.proceedButton}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
