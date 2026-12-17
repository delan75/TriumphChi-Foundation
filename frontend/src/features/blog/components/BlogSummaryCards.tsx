import { Archive, CalendarClock, ClipboardList, FileText, Send, Sparkles } from 'lucide-react';
import { KpiCard, KpiGrid, formatKpiCount } from '../../../components/staff/KpiCard';
import type { BlogPostSummary } from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import type { BlogCopy } from '../blogContent';

interface BlogSummaryCardsProps {
  summary?: BlogPostSummary;
  copy: BlogCopy;
  locale: Locale;
}

const cardConfig = [
  { key: 'total', icon: FileText, tone: 'bg-ink-900 text-white' },
  { key: 'draft', icon: ClipboardList, tone: 'bg-blue-50 text-blue-800' },
  { key: 'review', icon: Send, tone: 'bg-amber-50 text-amber-800' },
  { key: 'published', icon: Sparkles, tone: 'bg-emerald-50 text-emerald-800' },
  { key: 'scheduled', icon: CalendarClock, tone: 'bg-violet-50 text-violet-800' },
  { key: 'archived', icon: Archive, tone: 'bg-ink-100 text-ink-700' },
] as const;

export function BlogSummaryCards({ summary, copy, locale }: BlogSummaryCardsProps) {
  const values = {
    total: summary?.total_count,
    draft: summary?.draft_count,
    review: summary?.review_count,
    published: summary?.published_count,
    scheduled: summary?.scheduled_count,
    archived: summary?.archived_count,
  };

  return (
    <KpiGrid className="md:grid-cols-3 xl:grid-cols-6">
      {cardConfig.map((card) => (
        <KpiCard
          key={card.key}
          label={copy.summary[card.key]}
          value={formatKpiCount(values[card.key], locale)}
          icon={card.icon}
          tone={card.tone}
        />
      ))}
    </KpiGrid>
  );
}
