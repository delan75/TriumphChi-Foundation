import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { GivingChannels } from '../../components/public/GivingChannels';
import { getPageByKey, publicNavigation } from '../../content/publicPages';
import { Locale, t } from '../../lib/i18n';

interface PublicFooterProps {
  locale: Locale;
}

export function PublicFooter({ locale }: PublicFooterProps) {
  const privacyPage = getPageByKey('privacy');

  return (
    <footer className="border-t border-foundation-100 bg-foundation-900 text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.2fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-3">
            <BrandLogo
              as="span"
              fallbackClassName="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white text-foundation-900"
            />
            <div>
              <p className="text-sm font-bold">{t(locale, 'appName')}</p>
              <p className="text-sm text-foundation-100">{t(locale, 'operationsSubtitle')}</p>
            </div>
          </div>
          <p className="mt-5 max-w-xl text-sm leading-6 text-foundation-100">
            {locale === 'fr'
              ? "Donner par alliance, protéger les enfants et accompagner leur chemin vers l'école."
              : 'Giving from a covenant, protecting children, and walking with them toward school.'}
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {publicNavigation.slice(1).map((item) => (
            <Link
              key={item.key}
              to={`/${locale}${item.path[locale]}`}
              className="focus-ring inline-flex min-h-11 items-center justify-between rounded-md px-3 text-sm font-semibold text-foundation-50 transition hover:bg-white/10"
            >
              {item.label[locale]}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <GivingChannels locale={locale} variant="dark" />
          <div className="flex flex-col gap-3 border-t border-white/10 pt-5 text-sm text-foundation-100 sm:flex-row sm:items-center sm:justify-between">
            <p>
              {locale === 'fr'
                ? '© 2026 Fondation TriumphChi. Tous droits reserves.'
                : '© 2026 TriumphChi Foundation. All rights reserved.'}
            </p>
            <Link
              to={`/${locale}${privacyPage.path[locale]}`}
              className="focus-ring inline-flex min-h-10 items-center rounded-md text-sm font-bold text-white transition hover:text-foundation-50"
            >
              {privacyPage.label[locale]}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
