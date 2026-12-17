import {
  BarChart3,
  Building2,
  ClipboardList,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Landmark,
  School,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { KpiGrid } from '../../../components/staff/KpiCard';
import { cn } from '../../../components/ui/cn';
import type { ReportCategory, ReportCategoryKey, ReportsCopy } from '../reportsContent';

type IconCategoryKey = Exclude<ReportCategoryKey, 'all'>;

const icons: Record<IconCategoryKey, LucideIcon> = {
  applications: ClipboardList,
  beneficiaries: GraduationCap,
  schools: School,
  donations: HeartHandshake,
  sponsorships: Users,
  funding: HandCoins,
  payments: Landmark,
  impact: BarChart3,
  operations: Building2,
};

export function ReportCategoryCards({
  copy,
  categories,
  activeCategory,
  onSelect,
}: {
  copy: ReportsCopy;
  categories: ReportCategory[];
  activeCategory: ReportCategoryKey;
  onSelect: (category: ReportCategoryKey) => void;
}) {
  if (!categories.length) {
    return null;
  }

  const total = categories.reduce((sum, category) => sum + category.available, 0);

  return (
    <KpiGrid className="min-w-0 md:grid-cols-3 2xl:grid-cols-5">
      <button
        type="button"
        onClick={() => onSelect('all')}
        aria-pressed={activeCategory === 'all'}
        className={cardClass(activeCategory === 'all')}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-xs font-bold uppercase text-ink-500 wrap-break-word">
            {copy.filters.all}
          </p>
          <p className="shrink-0 text-xl font-black tabular-nums text-ink-950 sm:text-2xl">
            {total}
          </p>
        </div>
        <p className="mt-3 text-sm font-semibold text-ink-600 wrap-break-word">
          {copy.sections.summary}
        </p>
      </button>

      {categories.map((category) => {
        const Icon = icons[category.key as IconCategoryKey] ?? BarChart3;

        return (
          <button
            type="button"
            key={category.key}
            onClick={() => onSelect(category.key)}
            aria-pressed={activeCategory === category.key}
            className={cardClass(activeCategory === category.key)}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-foundation-600 text-white sm:h-10 sm:w-10">
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </span>
              <p className="shrink-0 text-xl font-black tabular-nums text-ink-950 sm:text-2xl">
                {category.available}
              </p>
            </div>
            <p className="mt-3 text-sm font-black text-ink-950 wrap-break-word">{category.label}</p>
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink-500">
              {category.description}
            </p>
          </button>
        );
      })}
    </KpiGrid>
  );
}

function cardClass(active: boolean) {
  return cn(
    'focus-ring flex min-w-0 flex-col rounded-md border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-xs sm:p-4',
    active
      ? 'border-foundation-200 bg-foundation-50'
      : 'border-ink-100 bg-white hover:border-foundation-100',
  );
}
