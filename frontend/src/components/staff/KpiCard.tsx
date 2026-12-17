import type { LucideIcon } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';
import type { Locale } from '../../lib/i18n';
import { cn } from '../ui/cn';

/**
 * Layout for every KPI card set in the staff workspace: one card per row on very small
 * screens (under 360px), two per row on standard phones, and the page's own column count
 * from `className` upwards (for example `md:grid-cols-3 xl:grid-cols-5`). While two
 * columns are shown, an odd last card takes the full row instead of leaving a gap.
 */
export function KpiGrid({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      data-kpi-grid=""
      className={cn(
        'grid grid-cols-1 gap-3 xs:grid-cols-2 xs:max-md:[&>*:last-child:nth-child(odd)]:col-span-2',
        className,
      )}
    >
      {children}
    </div>
  );
}

interface KpiCardProps {
  label: ReactNode;
  value: ReactNode;
  icon?: LucideIcon;
  /** Background and text colour classes for the icon tile. */
  tone?: string;
  /** Optional control shown opposite the icon, such as an "Open" link. */
  action?: ReactNode;
  className?: string;
}

/**
 * The card stacks icon, label and value so that it fits a half-width phone column
 * (about 130px of content): labels wrap, and long values break instead of overflowing.
 */
export function KpiCard({
  label,
  value,
  icon: Icon,
  tone = 'bg-foundation-50 text-foundation-700',
  action,
  className,
}: KpiCardProps) {
  return (
    <article
      className={cn(
        'flex min-w-0 flex-col rounded-md border border-ink-100 bg-white p-3 shadow-xs sm:p-4',
        className,
      )}
    >
      {Icon || action ? (
        <div className="flex min-w-0 items-start justify-between gap-2">
          {Icon ? (
            <span
              className={cn(
                'grid h-9 w-9 shrink-0 place-items-center rounded-md sm:h-10 sm:w-10',
                tone,
              )}
            >
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </span>
          ) : null}
          {action}
        </div>
      ) : null}
      <p
        className={cn(
          'text-xs font-semibold leading-snug text-ink-500 wrap-break-word sm:text-sm',
          Icon || action ? 'mt-3' : null,
        )}
      >
        {label}
      </p>
      <p className="mt-1 text-xl font-black leading-tight tracking-tight text-ink-900 tabular-nums wrap-anywhere sm:text-2xl">
        {value}
      </p>
    </article>
  );
}

export function formatKpiCount(value: number | null | undefined, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(value ?? 0);
}
