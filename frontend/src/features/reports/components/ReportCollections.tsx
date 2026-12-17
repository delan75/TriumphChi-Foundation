import { CalendarClock, Eye, FileCheck2 } from 'lucide-react';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import type { ReportSnapshotRecord } from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import {
  fillCopy,
  formatReportDate,
  type ReportsCopy,
  type ScheduledReport,
} from '../reportsContent';
import { useReportExport } from '../useReportExport';
import { ReportExportButtons } from './ReportExportButtons';

/** The latest generated versions; each opens in the viewer or downloads in any format. */
export function SavedReportsPanel({
  copy,
  locale,
  reports,
  onOpen,
}: {
  copy: ReportsCopy;
  locale: Locale;
  reports: ReportSnapshotRecord[];
  onOpen: (uuid: string) => void;
}) {
  const exporter = useReportExport();

  if (!reports.length) {
    return (
      <p className="rounded-md border border-dashed border-ink-200 p-5 text-sm text-ink-500">
        {copy.table.empty}
      </p>
    );
  }

  return (
    <div className="grid gap-3">
      {exporter.error ? (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {copy.viewer.exportFailed} {exporter.error}
        </p>
      ) : null}
      {reports.map((report) => (
        <article
          key={report.uuid}
          className="min-w-0 rounded-md border border-ink-100 bg-white p-4 shadow-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="flex flex-wrap justify-end gap-2">
              <StatusBadge label={fillCopy(copy.viewer.version, { version: report.version })} />
              <StatusBadge
                label={report.is_latest ? copy.viewer.latest : copy.viewer.older}
                tone={report.is_latest ? 'success' : 'warning'}
              />
            </div>
          </div>
          <h3 className="mt-4 text-sm font-black text-ink-950 wrap-break-word">{report.title}</h3>
          <p className="mt-1 text-xs text-ink-500 wrap-break-word">
            {report.filters.length
              ? report.filters.map((filter) => `${filter.label}: ${filter.value}`).join(' · ')
              : copy.viewer.allRecords}
          </p>
          <dl className="mt-3 grid gap-2 text-sm">
            <Line
              label={copy.viewer.generatedAt}
              value={formatReportDate(report.generated_at, locale)}
            />
            <Line label={copy.viewer.generatedBy} value={report.generated_by ?? '—'} />
            <Line
              label={copy.viewer.rows}
              value={new Intl.NumberFormat(locale).format(report.row_count)}
            />
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpen(report.uuid)}
              className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md bg-foundation-600 px-3 text-sm font-black text-white transition hover:bg-foundation-900"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              {copy.actions.open}
            </button>
            <ReportExportButtons copy={copy} uuid={report.uuid} exporter={exporter} compact />
          </div>
        </article>
      ))}
    </div>
  );
}

export function ScheduledReportsPanel({
  copy,
  reports,
}: {
  copy: ReportsCopy;
  reports: ScheduledReport[];
}) {
  if (!reports.length) {
    return (
      <p className="rounded-md border border-dashed border-ink-200 p-5 text-sm text-ink-500">
        {copy.scheduledEmpty}
      </p>
    );
  }

  return (
    <div className="grid gap-3">
      {reports.map((report) => (
        <article
          key={report.title}
          className="rounded-md border border-ink-100 bg-white p-4 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-blue-50 text-blue-700">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-ink-950">{report.title}</h3>
              <p className="mt-1 text-sm text-ink-500">{report.cadence}</p>
            </div>
          </div>
          <dl className="mt-4 grid gap-2 text-sm">
            <Line label="Recipient" value={report.recipient} />
            <Line label="Next run" value={report.nextRun} />
          </dl>
        </article>
      ))}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right font-bold text-ink-900">{value}</dd>
    </div>
  );
}
