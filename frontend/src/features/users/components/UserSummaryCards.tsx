import { ShieldCheck, UserCheck, UserPlus, UserRoundX, LockKeyhole } from 'lucide-react';
import { KpiCard, KpiGrid, formatKpiCount } from '../../../components/staff/KpiCard';
import type { ManagedUserSummary } from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import type { UsersCopy } from '../usersContent';

interface UserSummaryCardsProps {
  summary?: ManagedUserSummary;
  copy: UsersCopy;
  locale: Locale;
}

export function UserSummaryCards({ summary, copy, locale }: UserSummaryCardsProps) {
  const cards = [
    {
      label: copy.summary.total,
      value: summary?.total_count,
      icon: ShieldCheck,
      tone: 'bg-foundation-50 text-foundation-700',
    },
    {
      label: copy.summary.active,
      value: summary?.active_count,
      icon: UserCheck,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: copy.summary.invited,
      value: summary?.invited_count,
      icon: UserPlus,
      tone: 'bg-blue-50 text-blue-700',
    },
    {
      label: copy.summary.suspended,
      value: summary?.suspended_count,
      icon: UserRoundX,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      label: copy.summary.locked,
      value: summary?.locked_count,
      icon: LockKeyhole,
      tone: 'bg-red-50 text-red-700',
    },
  ];

  return (
    <KpiGrid className="md:grid-cols-3 xl:grid-cols-5">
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
