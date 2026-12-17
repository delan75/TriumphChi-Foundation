import { useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import type { DonationListParams, DonationManagementSummary } from '../../../lib/api';
import type { FundingCopy } from '../fundingContent';

interface DonationFiltersProps {
  copy: FundingCopy;
  filters: DonationListParams;
  summary?: DonationManagementSummary;
  onChange: (filters: DonationListParams) => void;
}

export function DonationFilters({ copy, filters, summary, onChange }: DonationFiltersProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const options = summary?.filter_options;
  const update = (key: keyof DonationListParams, value: string) => {
    onChange({ ...filters, [key]: value || undefined, page: 1 });
  };

  const activeFilterCount = [
    filters.status,
    filters.source,
    filters.currency,
    filters.country,
    filters.region_id,
  ].filter(Boolean).length;

  return (
    <section className="rounded-md border border-ink-100 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-3">
        {/* Mobile header row: Search + Collapsible Filter Toggle */}
        <div className="flex items-end gap-2 lg:hidden">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="donation-search-mobile"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="donation-search-mobile"
                value={filters.search ?? ''}
                onChange={(event) => update('search', event.target.value)}
                placeholder={copy.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden"
              />
            </div>
          </div>

          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="donation-filter-panel"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="focus-ring inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 transition hover:bg-ink-50"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.filters}</span>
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
          id="donation-filter-panel"
          className={`${
            filtersOpen ? 'grid' : 'hidden'
          } grid-cols-2 items-end gap-3 lg:grid lg:grid-cols-12`}
        >
          {/* Desktop Search */}
          <div className="hidden min-w-0 lg:col-span-4 lg:block">
            <label
              htmlFor="donation-search"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="donation-search"
                value={filters.search ?? ''}
                onChange={(event) => update('search', event.target.value)}
                placeholder={copy.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden"
              />
            </div>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <SelectFilter
              label={copy.status}
              value={filters.status ?? ''}
              onChange={(value) => update('status', value)}
              emptyLabel={copy.allStatuses}
              options={options?.statuses ?? []}
            />
          </div>

          <div className="min-w-0 lg:col-span-2">
            <SelectFilter
              label={copy.source}
              value={filters.source ?? ''}
              onChange={(value) => update('source', value)}
              emptyLabel={copy.allSources}
              options={options?.providers ?? []}
            />
          </div>

          <div className="min-w-0 lg:col-span-2">
            <SelectFilter
              label={copy.currency}
              value={filters.currency ?? ''}
              onChange={(value) => update('currency', value)}
              emptyLabel={copy.allCurrencies}
              options={options?.currencies ?? []}
            />
          </div>

          <div className="min-w-0 lg:col-span-2">
            <SelectFilter
              label={copy.country}
              value={filters.country ?? ''}
              onChange={(value) => update('country', value)}
              emptyLabel={copy.allCountries}
              options={(options?.countries ?? []).map((country) => ({
                value: country.value,
                label: country.label,
              }))}
            />
          </div>

          <div className="min-w-0 lg:col-span-3">
            <SelectFilter
              label={copy.region}
              value={filters.region_id ? String(filters.region_id) : ''}
              onChange={(value) =>
                onChange({ ...filters, region_id: value ? Number(value) : undefined, page: 1 })
              }
              emptyLabel={copy.allRegions}
              options={(options?.regions ?? []).map((region) => ({
                value: region.value,
                label: region.label,
              }))}
            />
          </div>

          {/* Clear button: fills 2nd col on mobile row 3, right-aligned inside row 2 on desktop */}
          <div className="min-w-0 lg:col-span-9 lg:flex lg:justify-end">
            <button
              type="button"
              onClick={() =>
                onChange({ per_page: filters.per_page, sort: 'created_at', direction: 'desc' })
              }
              className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-ink-200 px-4 text-sm font-semibold text-ink-700 transition hover:bg-ink-50 lg:w-auto"
            >
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.clear}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function SelectFilter({
  label,
  value,
  emptyLabel,
  options,
  onChange,
}: {
  label: string;
  value: string;
  emptyLabel: string;
  options: Array<string | { value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
      <span className="block truncate">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring mt-2 min-h-11 w-full min-w-0 truncate rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold normal-case text-ink-800"
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => {
          const optionValue = typeof option === 'string' ? option : option.value;
          const optionLabel = typeof option === 'string' ? option : option.label;

          return (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          );
        })}
      </select>
    </label>
  );
}
