import { SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReportFilterOptions, ReportGeneratePayload } from '../../../lib/api';
import { cn } from '../../../components/ui/cn';
import { fillCopy, type ReportTemplate, type ReportsCopy } from '../reportsContent';

type ReportFilters = NonNullable<ReportGeneratePayload['filters']>;
type FilterKey = 'region_id' | 'school_id' | 'academic_year' | 'support_status' | 'funding_status';

/** Choices that belong to one report; they start again when another report is chosen. */
interface BuilderState {
  columns: string[];
  filters: ReportFilters;
  direction: 'asc' | 'desc';
  format: string;
}

function initialState(template: ReportTemplate | undefined): BuilderState {
  return {
    columns: template?.columns.map((column) => column.key) ?? [],
    filters: {},
    direction: template?.defaultSort.direction ?? 'asc',
    format: template?.format ?? 'PDF',
  };
}

export function CustomReportBuilder({
  copy,
  templates,
  filterOptions,
  isWorking = false,
  onGenerate,
}: {
  copy: ReportsCopy;
  templates: ReportTemplate[];
  filterOptions?: ReportFilterOptions;
  isWorking?: boolean;
  onGenerate: (payload: ReportGeneratePayload) => void;
}) {
  const [templateKey, setTemplateKey] = useState(templates[0]?.key ?? '');
  const template = useMemo(
    () => templates.find((item) => item.key === templateKey) ?? templates[0],
    [templateKey, templates],
  );
  const [state, setState] = useState<BuilderState>(() => initialState(template));

  const chooseTemplate = (key: string) => {
    setTemplateKey(key);
    setState(initialState(templates.find((item) => item.key === key)));
  };

  if (!template) {
    return (
      <p className="rounded-md border border-dashed border-ink-200 p-5 text-sm text-ink-500">
        {copy.table.empty}
      </p>
    );
  }

  const allSelected = state.columns.length === template.columns.length;
  const canGenerate = state.columns.length > 0 && !isWorking;
  const sortColumn =
    template.columns.find((column) => column.key === template.defaultSort.column)?.label ??
    template.defaultSort.column;

  const filterFields: Array<{
    key: FilterKey;
    label: string;
    options: ReportFilterOptions[keyof ReportFilterOptions];
  }> = [
    { key: 'region_id', label: copy.builder.region, options: filterOptions?.regions ?? [] },
    { key: 'school_id', label: copy.builder.school, options: filterOptions?.schools ?? [] },
    {
      key: 'academic_year',
      label: copy.builder.academicYear,
      options: filterOptions?.academic_years ?? [],
    },
    {
      key: 'support_status',
      label: copy.builder.supportStatus,
      options: filterOptions?.support_statuses ?? [],
    },
    {
      key: 'funding_status',
      label: copy.builder.fundingStatus,
      options: filterOptions?.funding_statuses ?? [],
    },
  ];
  const usedFilters = filterFields.filter((field) => template.filters.includes(field.key));

  const toggleColumn = (key: string) =>
    setState((current) => ({
      ...current,
      columns: current.columns.includes(key)
        ? current.columns.filter((column) => column !== key)
        : [...current.columns, key],
    }));

  const updateFilter = (key: FilterKey, value: string) =>
    setState((current) => {
      const filters = { ...current.filters };

      if (value) {
        filters[key] = value;
      } else {
        delete filters[key];
      }

      return { ...current, filters };
    });

  const generate = () => {
    if (!canGenerate) {
      return;
    }

    onGenerate({
      template_key: template.key,
      format: state.format,
      filters: Object.keys(state.filters).length ? state.filters : undefined,
      // Every column is the standard version of the report, which others may already have.
      fields: allSelected ? undefined : state.columns,
      sort: state.direction,
      source: 'custom_report_builder',
    });
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="grid content-start gap-4">
        <label className="block">
          <span className="text-xs font-bold uppercase text-ink-500">{copy.builder.dataset}</span>
          <select
            value={template.key}
            onChange={(event) => chooseTemplate(event.target.value)}
            className="focus-ring mt-1 min-h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
          >
            {templates.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        {usedFilters.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {usedFilters.map((field, index) => (
              <SelectFilter
                key={field.key}
                label={field.label}
                allLabel={copy.filters.all}
                emptyLabel={copy.builder.noOptions}
                value={state.filters[field.key] ?? ''}
                options={field.options}
                onChange={(value) => updateFilter(field.key, value)}
                className={
                  usedFilters.length % 2 === 1 && index === usedFilters.length - 1
                    ? 'sm:col-span-2'
                    : undefined
                }
              />
            ))}
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-ink-200 p-4 text-sm text-ink-500">
            {copy.builder.noFilters}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-bold uppercase text-ink-500">
              {fillCopy(copy.builder.sort, { column: sortColumn })}
            </span>
            <select
              value={state.direction}
              onChange={(event) =>
                setState((current) => ({
                  ...current,
                  direction: event.target.value as 'asc' | 'desc',
                }))
              }
              className="focus-ring mt-1 min-h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
            >
              <option value="asc">{copy.builder.ascending}</option>
              <option value="desc">{copy.builder.descending}</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase text-ink-500">{copy.builder.output}</span>
            <select
              value={state.format}
              onChange={(event) =>
                setState((current) => ({ ...current, format: event.target.value }))
              }
              className="focus-ring mt-1 min-h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
            >
              {template.formats.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs leading-5 text-ink-500">
              {copy.builder.outputHint}
            </span>
          </label>
        </div>
      </div>

      <div className="grid content-start gap-4">
        <fieldset>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="text-xs font-bold uppercase text-ink-500">
              {copy.builder.columns}
            </legend>
            <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-ink-700">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() =>
                  setState((current) => ({
                    ...current,
                    columns: allSelected ? [] : template.columns.map((column) => column.key),
                  }))
                }
                className="h-4 w-4 rounded-sm border-ink-300 text-foundation-600"
              />
              {copy.builder.allColumns}
            </label>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {template.columns.map((column) => (
              <label
                key={column.key}
                className="flex min-h-11 items-center gap-3 rounded-md border border-ink-100 px-3 text-sm font-semibold text-ink-700"
              >
                <input
                  type="checkbox"
                  checked={state.columns.includes(column.key)}
                  onChange={() => toggleColumn(column.key)}
                  className="h-4 w-4 shrink-0 rounded-sm border-ink-300 text-foundation-600"
                />
                <span className="min-w-0 wrap-break-word">{column.label}</span>
              </label>
            ))}
          </div>
          {state.columns.length === 0 ? (
            <p role="alert" className="mt-2 text-sm font-semibold text-red-700">
              {copy.builder.noColumns}
            </p>
          ) : null}
        </fieldset>

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setState(initialState(template))}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md border border-ink-200 px-4 text-sm font-black text-ink-700 transition hover:bg-ink-50"
          >
            {copy.actions.clear}
          </button>
          <button
            type="button"
            onClick={generate}
            disabled={!canGenerate}
            className={cn(
              'focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-black text-white transition',
              canGenerate ? 'bg-ink-900 hover:bg-ink-700' : 'cursor-not-allowed bg-ink-300',
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {copy.actions.buildReport}
          </button>
        </div>
      </div>
    </div>
  );
}

function SelectFilter({
  label,
  allLabel,
  emptyLabel,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  allLabel: string;
  emptyLabel: string;
  value: string;
  options: Array<{ value: string; label: string; count?: number }>;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="text-xs font-bold uppercase text-ink-500">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={!options.length}
        className={cn(
          'focus-ring mt-1 min-h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800',
          !options.length && 'cursor-not-allowed bg-ink-50 text-ink-400',
        )}
      >
        <option value="">{options.length ? allLabel : emptyLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.count !== undefined ? `${option.label} (${option.count})` : option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
