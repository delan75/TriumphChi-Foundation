import { useState, type ReactNode } from 'react';
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import type { BeneficiaryListParams } from '../../../lib/api';
import type { BeneficiariesCopy } from '../beneficiariesContent';

interface BeneficiaryFiltersProps {
  copy: BeneficiariesCopy;
  filters: BeneficiaryListParams;
  onChange: (filters: BeneficiaryListParams) => void;
}

const statusOptions = [
  'application',
  'verification',
  'review',
  'accepted',
  'active_support',
  'graduated',
  'archived',
];

export function BeneficiaryFilters({ copy, filters, onChange }: BeneficiaryFiltersProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const update = (key: keyof BeneficiaryListParams, value: string) => {
    onChange({
      ...filters,
      page: 1,
      [key]: value || undefined,
    });
  };

  const activeFilterCount = [
    filters.status,
    filters.funding_status,
    filters.sponsor_status,
    filters.gender,
    filters.academic_year,
    filters.education_level,
  ].filter(Boolean).length;

  const resetFilters = () =>
    onChange({
      page: 1,
      per_page: filters.per_page,
      sort: filters.sort,
      direction: filters.direction,
    });

  return (
    <section className="min-w-0 rounded-md border border-ink-100 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-3">
        {/* Mobile header row: Search + Collapsible Filter Toggle */}
        <div className="flex items-end gap-2 lg:hidden">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="beneficiary-search-mobile"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters.search}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="beneficiary-search-mobile"
                type="search"
                value={filters.search ?? ''}
                onChange={(event) => update('search', event.target.value)}
                placeholder={copy.filters.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden placeholder:text-ink-400"
              />
            </div>
          </div>

          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="beneficiary-filter-panel"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="focus-ring inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 transition hover:bg-ink-50"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.filters.search}</span>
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
          id="beneficiary-filter-panel"
          className={`${
            filtersOpen ? 'grid' : 'hidden'
          } grid-cols-2 items-end gap-3 lg:grid lg:grid-cols-12`}
        >
          {/* Desktop Search */}
          <div className="hidden min-w-0 lg:col-span-4 lg:block">
            <label
              htmlFor="beneficiary-search"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters.search}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="beneficiary-search"
                type="search"
                value={filters.search ?? ''}
                onChange={(event) => update('search', event.target.value)}
                placeholder={copy.filters.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden placeholder:text-ink-400"
              />
            </div>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Select
              label={copy.filters.status}
              value={filters.status ?? ''}
              onChange={(value) => update('status', value)}
            >
              <option value="">{copy.filters.all}</option>
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {humanize(status)}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Select
              label={copy.filters.funding}
              value={filters.funding_status ?? ''}
              onChange={(value) => update('funding_status', value)}
            >
              <option value="">{copy.filters.all}</option>
              <option value="funded">{copy.filters.funded}</option>
              <option value="funding_gap">{copy.filters.fundingGap}</option>
            </Select>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Select
              label={copy.filters.sponsor}
              value={filters.sponsor_status ?? ''}
              onChange={(value) => update('sponsor_status', value)}
            >
              <option value="">{copy.filters.all}</option>
              <option value="sponsored">{copy.filters.sponsored}</option>
              <option value="unsponsored">{copy.filters.unsponsored}</option>
            </Select>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Select
              label={copy.filters.gender}
              value={filters.gender ?? ''}
              onChange={(value) => update('gender', value)}
            >
              <option value="">{copy.filters.all}</option>
              <option value="female">{copy.filters.female}</option>
              <option value="male">{copy.filters.male}</option>
            </Select>
          </div>

          <div className="min-w-0 lg:col-span-3">
            <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
              <span className="block truncate">{copy.filters.academicYear}</span>
              <input
                type="text"
                value={filters.academic_year ?? ''}
                onChange={(event) => update('academic_year', event.target.value)}
                className="focus-ring mt-2 min-h-11 w-full min-w-0 rounded-md border border-ink-200 bg-white px-3 text-sm font-medium text-ink-900"
              />
            </label>
          </div>

          <div className="min-w-0 lg:col-span-3">
            <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
              <span className="block truncate">{copy.filters.classLevel}</span>
              <input
                type="text"
                value={filters.education_level ?? ''}
                onChange={(event) => update('education_level', event.target.value)}
                className="focus-ring mt-2 min-h-11 w-full min-w-0 rounded-md border border-ink-200 bg-white px-3 text-sm font-medium text-ink-900"
              />
            </label>
          </div>

          {/* Reset button: spans 2 cols on mobile row 4 (6 filters = 3 rows of 2), right-aligned on desktop row 2 */}
          <div className="col-span-2 min-w-0 lg:col-span-6 lg:flex lg:justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-ink-200 bg-white px-4 text-sm font-semibold text-ink-700 transition hover:bg-ink-50 lg:w-auto"
            >
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{copy.filters.reset}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
      <span className="block truncate">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring mt-2 min-h-11 w-full min-w-0 truncate rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold normal-case text-ink-800"
      >
        {children}
      </select>
    </label>
  );
}

function humanize(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
