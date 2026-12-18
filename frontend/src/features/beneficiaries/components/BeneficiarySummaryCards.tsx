import {
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  MapPinned,
  UsersRound,
  WalletCards,
} from 'lucide-react';
import { KpiCard, KpiGrid, formatKpiCount } from '../../../components/staff/KpiCard';
import type { BeneficiarySummary } from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import type { BeneficiariesCopy } from '../beneficiariesContent';

interface BeneficiarySummaryCardsProps {
  summary?: BeneficiarySummary;
  copy: BeneficiariesCopy;
  locale: Locale;
}

export function BeneficiarySummaryCards({ summary, copy, locale }: BeneficiarySummaryCardsProps) {
  const cards = [
    {
      label: copy.summary.total,
      value: summary?.total_count,
      icon: UsersRound,
      tone: 'bg-foundation-50 text-foundation-800',
    },
    {
      label: copy.summary.active,
      value: summary?.active_support_count,
      icon: CheckCircle2,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: copy.summary.awaiting,
      value: summary?.awaiting_sponsorship_count,
      icon: WalletCards,
      tone: 'bg-blue-50 text-blue-700',
    },
    {
      label: copy.summary.fundingGap,
      value: summary?.funding_gap_count,
      icon: AlertTriangle,
      tone: 'bg-amber-50 text-amber-800',
    },
    {
      label: copy.summary.schoolChanges,
      value: summary?.school_changes_count,
      icon: MapPinned,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      label: copy.summary.graduated,
      value: summary?.graduated_count,
      icon: GraduationCap,
      tone: 'bg-ink-100 text-ink-700',
    },
  ];

  return (
    <KpiGrid className="md:grid-cols-3 xl:grid-cols-6">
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
