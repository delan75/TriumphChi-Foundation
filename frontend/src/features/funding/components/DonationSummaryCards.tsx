import { CheckCircle2, Clock3, CircleAlert, WalletCards } from 'lucide-react';
import type { DonationManagementSummary } from '../../../lib/api';
import { KpiCard, KpiGrid, formatKpiCount } from '../../../components/staff/KpiCard';
import type { FundingCopy } from '../fundingContent';
import type { Locale } from '../../../lib/i18n';

interface DonationSummaryCardsProps {
  summary?: DonationManagementSummary;
  copy: FundingCopy;
  locale: Locale;
}

export function DonationSummaryCards({ summary, copy, locale }: DonationSummaryCardsProps) {
  const cards = [
    {
      label: copy.summary.total,
      value: summary?.total_count,
      icon: WalletCards,
      tone: 'bg-foundation-50 text-foundation-800 ring-1 ring-foundation-100',
    },
    {
      label: copy.summary.confirmed,
      value: summary?.status_counts.confirmed,
      icon: CheckCircle2,
      tone: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
    },
    {
      label: copy.summary.pending,
      value: summary?.status_counts.pending,
      icon: Clock3,
      tone: 'bg-amber-50 text-amber-800 ring-1 ring-amber-100',
    },
    {
      label: copy.summary.failed,
      value: summary?.status_counts.failed,
      icon: CircleAlert,
      tone: 'bg-red-50 text-red-700 ring-1 ring-red-100',
    },
  ];

  return (
    <KpiGrid className="xl:grid-cols-4">
      {cards.map((card) => (
        <KpiCard
          key={card.label}
          label={card.label}
          value={formatKpiCount(card.value, locale)}
          icon={card.icon}
          tone={card.tone}
        />
      ))}
    </KpiGrid>
  );
}
