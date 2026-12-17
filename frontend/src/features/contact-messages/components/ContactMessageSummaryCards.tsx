import { Archive, FileText, Inbox, MessageCircleReply, UserCheck } from 'lucide-react';
import { KpiCard, KpiGrid, formatKpiCount } from '../../../components/staff/KpiCard';
import type { ContactMessageSummary } from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import type { ContactMessagesCopy } from '../contactMessagesContent';

interface ContactMessageSummaryCardsProps {
  summary?: ContactMessageSummary;
  copy: ContactMessagesCopy;
  locale: Locale;
}

export function ContactMessageSummaryCards({
  summary,
  copy,
  locale,
}: ContactMessageSummaryCardsProps) {
  const cards = [
    {
      label: copy.summary.total,
      value: summary?.total_count,
      icon: Inbox,
      tone: 'bg-foundation-50 text-foundation-800',
    },
    {
      label: copy.summary.new,
      value: summary?.status_counts.new,
      icon: Archive,
      tone: 'bg-amber-50 text-amber-800',
    },
    {
      label: copy.summary.reviewing,
      value: summary?.status_counts.reviewing,
      icon: UserCheck,
      tone: 'bg-blue-50 text-blue-800',
    },
    {
      label: copy.summary.replied,
      value: summary?.status_counts.replied,
      icon: MessageCircleReply,
      tone: 'bg-emerald-50 text-emerald-800',
    },
    {
      label: copy.summary.attachments,
      value: summary?.attachments_count,
      icon: FileText,
      tone: 'bg-ink-100 text-ink-700',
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
