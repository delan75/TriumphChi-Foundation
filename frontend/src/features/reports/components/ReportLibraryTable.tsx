import { Eye, FileText, Play, RefreshCcw } from 'lucide-react';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import type { Locale } from '../../../lib/i18n';
import { formatReportDate, type ReportTemplate, type ReportsCopy } from '../reportsContent';

export type ReportLibraryAction = 'view' | 'generate' | 'regenerate';

/**
 * The reports a user can run. A report with a saved version opens it; one without is
 * generated. Regenerating always builds a new version and keeps the earlier ones.
 */
export function ReportLibraryTable({
  copy,
  locale,
  reports,
  busyKey,
  onAction,
}: {
  copy: ReportsCopy;
  locale: Locale;
  reports: ReportTemplate[];
  busyKey?: string | null;
  onAction: (report: ReportTemplate, action: ReportLibraryAction) => void;
}) {
  if (!reports.length) {
    return (
      <p className="rounded-md border border-dashed border-ink-200 p-5 text-sm text-ink-500">
        {copy.table.empty}
      </p>
    );
  }

  return (
    <>
      <ul className="grid gap-3 md:hidden">
        {reports.map((report) => (
          <li key={report.key} className="rounded-md border border-ink-100 bg-white p-4 shadow-xs">
            <div className="flex items-start gap-3">
              <ReportIcon />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-ink-950 wrap-break-word">{report.name}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge label={report.categoryLabel} tone="info" />
                  <span className="text-xs text-ink-500">
                    {lastGenerated(report, copy, locale)}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Actions
                copy={copy}
                report={report}
                busy={busyKey === report.key}
                onAction={onAction}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden min-w-0 overflow-x-auto md:block">
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead>
            <tr className="text-xs font-bold uppercase text-ink-400">
              <th className="border-b border-ink-100 px-3 py-3">{copy.table.report}</th>
              <th className="border-b border-ink-100 px-3 py-3">{copy.table.category}</th>
              <th className="border-b border-ink-100 px-3 py-3">{copy.table.lastGenerated}</th>
              <th className="border-b border-ink-100 px-3 py-3 text-right">{copy.table.actions}</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((report) => (
              <tr key={report.key}>
                <td className="border-b border-ink-100 px-3 py-4">
                  <div className="flex items-center gap-3">
                    <ReportIcon />
                    <div className="min-w-0">
                      <p className="text-sm font-black text-ink-950">{report.name}</p>
                      <p className="mt-1 text-xs text-ink-500">
                        {report.latestSnapshot
                          ? `v${report.latestSnapshot.version} · ${report.format}`
                          : report.format}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="border-b border-ink-100 px-3 py-4">
                  <StatusBadge label={report.categoryLabel} tone="info" />
                </td>
                <td className="border-b border-ink-100 px-3 py-4 text-sm font-semibold text-ink-700">
                  {lastGenerated(report, copy, locale)}
                </td>
                <td className="border-b border-ink-100 px-3 py-4">
                  <div className="flex justify-end gap-2">
                    <Actions
                      copy={copy}
                      report={report}
                      busy={busyKey === report.key}
                      onAction={onAction}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function lastGenerated(report: ReportTemplate, copy: ReportsCopy, locale: Locale) {
  return report.lastGenerated ? formatReportDate(report.lastGenerated, locale) : copy.table.never;
}

function ReportIcon() {
  return (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ink-50 text-foundation-700">
      <FileText className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

function Actions({
  copy,
  report,
  busy,
  onAction,
}: {
  copy: ReportsCopy;
  report: ReportTemplate;
  busy: boolean;
  onAction: (report: ReportTemplate, action: ReportLibraryAction) => void;
}) {
  const secondary =
    'focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-ink-200 px-3 text-xs font-black text-ink-700 transition hover:bg-ink-50 disabled:cursor-wait disabled:opacity-60';
  const primary =
    'focus-ring inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-foundation-600 px-3 text-xs font-black text-white transition hover:bg-foundation-900 disabled:cursor-wait disabled:opacity-60';

  if (!report.latestSnapshot) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => onAction(report, 'generate')}
        className={`${primary} col-span-2`}
      >
        <Play className="h-4 w-4" aria-hidden="true" />
        {copy.actions.generate}
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => onAction(report, 'regenerate')}
        className={secondary}
        aria-label={`${copy.actions.regenerate}: ${report.name}`}
      >
        <RefreshCcw className="h-4 w-4" aria-hidden="true" />
        {copy.actions.regenerate}
      </button>
      <button
        type="button"
        onClick={() => onAction(report, 'view')}
        className={primary}
        aria-label={`${copy.actions.view}: ${report.name}`}
      >
        <Eye className="h-4 w-4" aria-hidden="true" />
        {copy.actions.view}
      </button>
    </>
  );
}
