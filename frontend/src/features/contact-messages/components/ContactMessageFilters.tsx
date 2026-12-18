import { useState } from 'react';
import { ChevronDown, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import type { ContactMessageListParams } from '../../../lib/api';
import type { ContactMessagesCopy } from '../contactMessagesContent';

interface ContactMessageFiltersProps {
  copy: ContactMessagesCopy;
  filters: ContactMessageListParams;
  onChange: (filters: ContactMessageListParams) => void;
}

const statuses = ['new', 'reviewing', 'replied', 'archived', 'spam'];
const reasons = [
  'general',
  'sponsorship',
  'assistance',
  'school',
  'volunteer',
  'partnership',
  'church',
  'corporate',
];

export function ContactMessageFilters({ copy, filters, onChange }: ContactMessageFiltersProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const setFilter = (next: Partial<ContactMessageListParams>) => {
    onChange({ ...filters, ...next, page: 1 });
  };

  const activeFilterCount = [
    filters.status,
    filters.reason,
    filters.has_attachments === true ? 'yes' : undefined,
  ].filter(Boolean).length;

  const resetFilters = () =>
    onChange({
      page: 1,
      per_page: filters.per_page ?? 12,
      sort: 'created_at',
      direction: 'desc',
    });

  return (
    <section className="min-w-0 rounded-md border border-ink-100 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-3">
        {/* Mobile header row: Search + Collapsible Filter Toggle */}
        <div className="flex items-end gap-2 lg:hidden">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="contact-message-search-mobile"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters.search}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="contact-message-search-mobile"
                value={filters.search ?? ''}
                onChange={(event) => setFilter({ search: event.target.value || undefined })}
                placeholder={copy.filters.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden placeholder:text-ink-400"
              />
            </div>
          </div>

          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="contact-message-filter-panel"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="focus-ring inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 transition hover:bg-ink-50"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.filters.toggle}</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-foundation-500 px-1.5 text-xs font-bold text-white">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Filter controls: 2-col collapsible grid on mobile, balanced 12-col grid on desktop */}
        <div
          id="contact-message-filter-panel"
          className={`${
            filtersOpen ? 'grid' : 'hidden'
          } grid-cols-2 items-end gap-3 lg:grid lg:grid-cols-12`}
        >
          {/* Desktop Search */}
          <div className="hidden min-w-0 lg:col-span-4 lg:block">
            <label
              htmlFor="contact-message-search"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters.search}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="contact-message-search"
                value={filters.search ?? ''}
                onChange={(event) => setFilter({ search: event.target.value || undefined })}
                placeholder={copy.filters.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden placeholder:text-ink-400"
              />
            </div>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
              <span className="block truncate">{copy.filters.status}</span>
              <select
                value={filters.status ?? ''}
                onChange={(event) => setFilter({ status: event.target.value || undefined })}
                className="focus-ring mt-2 min-h-11 w-full min-w-0 truncate rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold normal-case text-ink-800"
              >
                <option value="">{copy.filters.all}</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {copy.statuses[status] ?? status}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
              <span className="block truncate">{copy.filters.reason}</span>
              <select
                value={filters.reason ?? ''}
                onChange={(event) => setFilter({ reason: event.target.value || undefined })}
                className="focus-ring mt-2 min-h-11 w-full min-w-0 truncate rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold normal-case text-ink-800"
              >
                <option value="">{copy.filters.all}</option>
                {reasons.map((reason) => (
                  <option key={reason} value={reason}>
                    {copy.reasons[reason] ?? reason}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
              <span className="block truncate">{copy.filters.attachments}</span>
              <select
                value={filters.has_attachments === true ? 'yes' : ''}
                onChange={(event) =>
                  setFilter({ has_attachments: event.target.value === 'yes' ? true : undefined })
                }
                className="focus-ring mt-2 min-h-11 w-full min-w-0 truncate rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold normal-case text-ink-800"
              >
                <option value="">{copy.filters.all}</option>
                <option value="yes">{copy.filters.withAttachments}</option>
              </select>
            </label>
          </div>

          {/* Reset button: sits in col 2 of row 2 on mobile, fits cleanly in remaining 2 cols on desktop */}
          <div className="min-w-0 lg:col-span-2">
            <button
              type="button"
              onClick={resetFilters}
              className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-ink-200 bg-white px-4 text-sm font-semibold text-ink-700 transition hover:bg-ink-50"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{copy.filters.reset}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
