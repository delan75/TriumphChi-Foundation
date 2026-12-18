import { AlertTriangle, History, Loader2, RefreshCcw } from 'lucide-react';
import { DashboardFormModal } from '../../../components/staff/DashboardFormModal';
import { KpiCard, KpiGrid } from '../../../components/staff/KpiCard';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { cn } from '../../../components/ui/cn';
import type {
  ReportRequestRecord,
  ReportSnapshotPreview,
  ReportSnapshotRecord,
} from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import { fillCopy, formatReportDate, type ReportsCopy } from '../reportsContent';
import { useReportExport } from '../useReportExport';
import { useReportRequest, useReportSnapshot, useReportSnapshotHistory } from '../useReports';
import { ReportExportButtons } from './ReportExportButtons';

/** What the viewer shows: a stored snapshot, or a request that will lead to one. */
export type ReportViewerTarget = { snapshotUuid: string } | { requestUuid: string };

const NUMERIC_COLUMNS = new Set(['number', 'amount']);

export function ReportSnapshotViewer({
  copy,
  locale,
  target,
  isRegenerating,
  onClose,
  onOpenSnapshot,
  onRegenerate,
  onRetry,
}: {
  copy: ReportsCopy;
  locale: Locale;
  target: ReportViewerTarget | null;
  isRegenerating: boolean;
  onClose: () => void;
  onOpenSnapshot: (uuid: string) => void;
  onRegenerate: (snapshot: ReportSnapshotRecord) => void;
  onRetry: (request: ReportRequestRecord) => void;
}) {
  const requestUuid = target && 'requestUuid' in target ? target.requestUuid : null;
  const requestQuery = useReportRequest(requestUuid);
  const request = requestQuery.data;
  const snapshotUuid =
    target && 'snapshotUuid' in target ? target.snapshotUuid : (request?.snapshot_uuid ?? null);
  const snapshotQuery = useReportSnapshot(snapshotUuid);
  const snapshot = snapshotQuery.data;
  const pending =
    Boolean(requestUuid) &&
    (requestQuery.isLoading || request?.status === 'queued' || request?.status === 'processing');
  const loadError = requestQuery.error ?? snapshotQuery.error;

  return (
    <DashboardFormModal
      isOpen={Boolean(target)}
      title={snapshot?.title ?? request?.title ?? copy.viewer.title}
      size="xl"
      closeLabel={copy.viewer.close}
      onClose={onClose}
    >
      <div className="p-4 sm:p-5">
        {pending ? (
          <Preparing copy={copy} progress={request?.progress ?? 5} />
        ) : request?.status === 'failed' ? (
          <Failed
            message={request.error ?? copy.viewer.failed}
            retryLabel={copy.viewer.retry}
            onRetry={() => onRetry(request)}
          />
        ) : loadError ? (
          <Failed message={loadError.message} />
        ) : !snapshot ? (
          <Loading label={copy.viewer.loading} />
        ) : (
          <SnapshotDetails
            copy={copy}
            locale={locale}
            snapshot={snapshot}
            reused={Boolean(requestUuid && request?.reused_snapshot)}
            isRegenerating={isRegenerating}
            onOpenSnapshot={onOpenSnapshot}
            onRegenerate={() => onRegenerate(snapshot)}
          />
        )}
      </div>
    </DashboardFormModal>
  );
}

function SnapshotDetails({
  copy,
  locale,
  snapshot,
  reused,
  isRegenerating,
  onOpenSnapshot,
  onRegenerate,
}: {
  copy: ReportsCopy;
  locale: Locale;
  snapshot: ReportSnapshotPreview;
  reused: boolean;
  isRegenerating: boolean;
  onOpenSnapshot: (uuid: string) => void;
  onRegenerate: () => void;
}) {
  const exporter = useReportExport();
  const historyQuery = useReportSnapshotHistory(snapshot.parameters_hash);
  const versions = historyQuery.data?.data ?? [];
  const latest = versions.find((version) => version.is_latest);
  const rowCount = new Intl.NumberFormat(locale).format(snapshot.row_count);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      {reused ? (
        <p className="rounded-md border border-blue-100 bg-blue-50 p-3 text-sm leading-6 text-blue-900">
          {copy.viewer.reused}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge label={fillCopy(copy.viewer.version, { version: snapshot.version })} />
        <StatusBadge
          label={snapshot.is_latest ? copy.viewer.latest : copy.viewer.older}
          tone={snapshot.is_latest ? 'success' : 'warning'}
        />
        {!snapshot.is_latest ? (
          <span className="text-sm text-ink-600">
            {fillCopy(copy.viewer.newerAvailable, { version: snapshot.latest_version })}{' '}
            {latest ? (
              <button
                type="button"
                onClick={() => onOpenSnapshot(latest.uuid)}
                className="focus-ring rounded-sm font-bold text-foundation-700 underline underline-offset-2"
              >
                {copy.viewer.openLatest}
              </button>
            ) : null}
          </span>
        ) : null}
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <Meta
          label={copy.viewer.generatedAt}
          value={formatReportDate(snapshot.generated_at, locale)}
        />
        <Meta label={copy.viewer.generatedBy} value={snapshot.generated_by ?? '—'} />
        <Meta label={copy.viewer.rows} value={rowCount} />
      </dl>

      <ul className="flex flex-wrap gap-2" aria-label={copy.viewer.filters}>
        {(snapshot.filters.length
          ? snapshot.filters
          : [{ key: 'all', label: '', value: copy.viewer.allRecords }]
        ).map((filter) => (
          <li
            key={filter.key}
            className="rounded-full border border-foundation-100 bg-foundation-50 px-3 py-1 text-xs text-ink-700"
          >
            {filter.label ? `${filter.label}: ` : null}
            <strong className="font-bold text-ink-900">{filter.value}</strong>
          </li>
        ))}
        {snapshot.sort ? (
          <li className="rounded-full border border-ink-100 bg-ink-50 px-3 py-1 text-xs text-ink-700">
            {copy.viewer.sortedBy}{' '}
            <strong className="font-bold text-ink-900">
              {snapshot.sort.label} {snapshot.sort.direction === 'desc' ? '↓' : '↑'}
            </strong>
          </li>
        ) : null}
      </ul>

      <div className="flex flex-col gap-3 rounded-md border border-ink-100 bg-ink-50/60 p-3 lg:flex-row lg:items-center lg:justify-between">
        <ReportExportButtons copy={copy} uuid={snapshot.uuid} exporter={exporter} />
        <div className="flex flex-col gap-1 lg:items-end">
          <button
            type="button"
            onClick={onRegenerate}
            disabled={isRegenerating}
            className="focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-ink-200 bg-white px-3 text-sm font-black text-ink-700 transition hover:bg-ink-50 disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCcw
              className={cn('h-4 w-4', isRegenerating && 'animate-spin')}
              aria-hidden="true"
            />
            {copy.actions.regenerate}
          </button>
          <p className="text-xs leading-5 text-ink-500 lg:max-w-xs lg:text-right">
            {copy.viewer.regenerateHint}
          </p>
        </div>
      </div>
      {exporter.error ? (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {copy.viewer.exportFailed} {exporter.error}
        </p>
      ) : null}

      {snapshot.summary.length ? (
        <section aria-label={copy.viewer.summary}>
          <h3 className="mb-2 text-xs font-bold uppercase text-ink-500">{copy.viewer.summary}</h3>
          <KpiGrid className="md:grid-cols-3 xl:grid-cols-4">
            {snapshot.summary.map((item, index) => (
              <KpiCard key={`${item.label}-${index}`} label={item.label} value={item.value} />
            ))}
          </KpiGrid>
        </section>
      ) : null}

      <section aria-label={copy.viewer.preview}>
        <h3 className="mb-2 text-xs font-bold uppercase text-ink-500">{copy.viewer.preview}</h3>
        {snapshot.row_count === 0 ? (
          <p className="rounded-md border border-dashed border-ink-200 p-5 text-sm text-ink-500">
            {copy.viewer.noRows}
          </p>
        ) : (
          <>
            <div className="max-h-[28rem] overflow-auto rounded-md border border-ink-100">
              <table className="w-full min-w-max border-separate border-spacing-0 text-left text-sm">
                <thead className="sticky top-0 z-10 bg-ink-50">
                  <tr>
                    {snapshot.columns.map((column) => (
                      <th
                        key={column.key}
                        scope="col"
                        className={cn(
                          'border-b border-ink-100 px-3 py-2 text-xs font-bold uppercase text-ink-500',
                          NUMERIC_COLUMNS.has(column.type) && 'text-right',
                        )}
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {snapshot.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="odd:bg-white even:bg-ink-50/40">
                      {row.map((value, index) => (
                        <td
                          key={snapshot.columns[index]?.key ?? index}
                          className={cn(
                            'border-b border-ink-100 px-3 py-2 text-ink-800',
                            NUMERIC_COLUMNS.has(snapshot.columns[index]?.type ?? '') &&
                              'text-right tabular-nums',
                          )}
                        >
                          {value}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {snapshot.rows_shown < snapshot.row_count ? (
              <p className="mt-2 text-xs text-ink-500">
                {fillCopy(copy.viewer.showing, {
                  shown: new Intl.NumberFormat(locale).format(snapshot.rows_shown),
                  total: rowCount,
                })}
              </p>
            ) : null}
          </>
        )}
      </section>

      {versions.length > 1 ? (
        <section aria-label={copy.viewer.history}>
          <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-ink-500">
            <History className="h-4 w-4" aria-hidden="true" />
            {copy.viewer.history}
          </h3>
          <ol className="grid gap-2">
            {versions.map((version) => (
              <li
                key={version.uuid}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-ink-100 px-3 py-2 text-sm"
              >
                <span className="min-w-0">
                  <strong className="font-black text-ink-900">
                    {fillCopy(copy.viewer.version, { version: version.version })}
                  </strong>
                  <span className="text-ink-500">
                    {' · '}
                    {formatReportDate(version.generated_at, locale)}
                    {version.generated_by ? ` · ${version.generated_by}` : ''}
                    {' · '}
                    {new Intl.NumberFormat(locale).format(version.row_count)} {copy.viewer.rows}
                  </span>
                </span>
                {version.uuid === snapshot.uuid ? (
                  <StatusBadge label={copy.viewer.viewing} tone="info" />
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSnapshot(version.uuid)}
                    className="focus-ring inline-flex min-h-9 items-center rounded-md border border-ink-200 px-3 text-xs font-black text-ink-700 transition hover:bg-ink-50"
                  >
                    {copy.actions.open}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-ink-100 px-3 py-2">
      <dt className="text-xs font-bold uppercase text-ink-500">{label}</dt>
      <dd className="mt-1 font-bold text-ink-900">{value}</dd>
    </div>
  );
}

function Preparing({ copy, progress }: { copy: ReportsCopy; progress: number }) {
  return (
    <div className="grid gap-3 rounded-md border border-dashed border-ink-200 p-6" role="status">
      <p className="flex items-center gap-2 text-base font-black text-ink-900">
        <Loader2 className="h-5 w-5 animate-spin text-foundation-700" aria-hidden="true" />
        {copy.viewer.preparing}
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
        <div
          className="h-full rounded-full bg-foundation-600 transition-[width] duration-500"
          style={{ width: `${Math.max(5, Math.min(100, progress))}%` }}
        />
      </div>
      <p className="text-sm leading-6 text-ink-500">{copy.viewer.preparingBody}</p>
    </div>
  );
}

function Failed({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="grid justify-items-start gap-3 rounded-md border border-red-100 bg-red-50 p-5">
      <p role="alert" className="flex items-start gap-2 text-sm font-bold text-red-800">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {message}
      </p>
      {onRetry && retryLabel ? (
        <button
          type="button"
          onClick={onRetry}
          className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md bg-white px-3 text-sm font-black text-ink-800 ring-1 ring-red-200 transition hover:bg-red-100"
        >
          <RefreshCcw className="h-4 w-4" aria-hidden="true" />
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="flex min-h-48 items-center justify-center gap-2 text-sm font-semibold text-ink-500">
      <Loader2 className="h-5 w-5 animate-spin text-foundation-700" aria-hidden="true" />
      {label}
    </div>
  );
}
