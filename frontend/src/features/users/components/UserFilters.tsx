import { useState, type ReactNode } from 'react';
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import type { ManagedUserListParams, UserAccessOptions } from '../../../lib/api';
import type { UsersCopy } from '../usersContent';

interface UserFiltersProps {
  copy: UsersCopy;
  filters: ManagedUserListParams;
  accessOptions?: UserAccessOptions;
  onChange: (filters: ManagedUserListParams) => void;
}

export function UserFilters({ copy, filters, accessOptions, onChange }: UserFiltersProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const update = (patch: ManagedUserListParams) => onChange({ ...filters, ...patch, page: 1 });

  const activeFilterCount = [
    filters.status,
    filters.role,
    filters.department,
    filters.position,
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
              htmlFor="user-search-mobile"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters.search}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="user-search-mobile"
                value={filters.search ?? ''}
                onChange={(event) => update({ search: event.target.value || undefined })}
                placeholder={copy.filters.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden placeholder:text-ink-400"
              />
            </div>
          </div>

          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="user-filter-panel"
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
          id="user-filter-panel"
          className={`${
            filtersOpen ? 'grid' : 'hidden'
          } grid-cols-2 items-end gap-3 lg:grid lg:grid-cols-12`}
        >
          {/* Desktop Search */}
          <div className="hidden min-w-0 lg:col-span-4 lg:block">
            <label
              htmlFor="user-search"
              className="block text-xs font-semibold uppercase text-ink-500"
            >
              {copy.filters.search}
            </label>
            <div className="mt-2 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3 focus-within:ring-2 focus-within:ring-foundation-500 focus-within:ring-offset-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <input
                id="user-search"
                value={filters.search ?? ''}
                onChange={(event) => update({ search: event.target.value || undefined })}
                placeholder={copy.filters.searchPlaceholder}
                className="min-h-10 w-full min-w-0 border-0 bg-transparent text-sm font-medium text-ink-900 outline-hidden placeholder:text-ink-400"
              />
            </div>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Select
              label={copy.filters.status}
              value={filters.status ?? ''}
              onChange={(value) => update({ status: value || undefined })}
            >
              <option value="">{copy.filters.allStatuses}</option>
              {(accessOptions?.statuses ?? []).map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Select
              label={copy.filters.role}
              value={filters.role ?? ''}
              onChange={(value) => update({ role: value || undefined })}
            >
              <option value="">{copy.filters.allRoles}</option>
              {(accessOptions?.roles ?? []).map((role) => (
                <option key={role.name} value={role.name}>
                  {role.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Field
              label={copy.filters.department}
              value={filters.department ?? ''}
              onChange={(value) => update({ department: value || undefined })}
            />
          </div>

          <div className="min-w-0 lg:col-span-2">
            <Field
              label={copy.filters.position}
              value={filters.position ?? ''}
              onChange={(value) => update({ position: value || undefined })}
            />
          </div>

          {/* Reset button: spans 2 cols on mobile row 3 (4 filters = 2 rows of 2), right-aligned on desktop row 2 */}
          <div className="col-span-2 min-w-0 lg:col-span-12 lg:flex lg:justify-end">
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

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block w-full min-w-0 text-xs font-semibold uppercase text-ink-500">
      <span className="block truncate">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring mt-2 min-h-11 w-full min-w-0 rounded-md border border-ink-200 bg-white px-3 text-sm font-medium normal-case text-ink-900 outline-hidden transition"
      />
    </label>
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
        className="focus-ring mt-2 min-h-11 w-full min-w-0 truncate rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold normal-case text-ink-800 outline-hidden transition"
      >
        {children}
      </select>
    </label>
  );
}
