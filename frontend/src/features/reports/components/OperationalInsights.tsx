import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { KpiGrid } from '../../../components/staff/KpiCard';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import type { Locale } from '../../../lib/i18n';
import type { OperationalInsight, ReportsCopy } from '../reportsContent';

export function OperationalInsights({
  copy,
  insights,
  locale,
}: {
  copy: ReportsCopy;
  insights: OperationalInsight[];
  locale: Locale;
}) {
  if (!insights.length) {
    return <p className="text-sm text-ink-500">{copy.table.empty}</p>;
  }

  return (
    <KpiGrid className="md:grid-cols-3 xl:grid-cols-5">
      {insights.map((insight) => (
        <Link
          key={insight.key}
          to={`/${locale}${insight.path}`}
          className="focus-ring group min-w-0 rounded-md border border-ink-100 bg-white p-3 shadow-xs transition sm:p-4 hover:-translate-y-0.5 hover:border-foundation-100 hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <StatusBadge label={insight.value} tone={insight.tone} />
            <ArrowUpRight
              className="h-4 w-4 text-ink-400 transition group-hover:text-foundation-700"
              aria-hidden="true"
            />
          </div>
          <p className="mt-3 text-sm font-black leading-snug text-ink-900 wrap-break-word sm:mt-4">
            {insight.label}
          </p>
        </Link>
      ))}
    </KpiGrid>
  );
}
