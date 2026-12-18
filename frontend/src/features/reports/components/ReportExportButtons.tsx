import { Download, Eye, Loader2 } from 'lucide-react';
import { cn } from '../../../components/ui/cn';
import type { ReportsCopy } from '../reportsContent';
import { REPORT_EXPORT_FORMATS, type ReportExporter } from '../useReportExport';

/** PDF preview and downloads of one snapshot, each made from it on request. */
export function ReportExportButtons({
  copy,
  uuid,
  exporter,
  compact = false,
}: {
  copy: ReportsCopy;
  uuid: string;
  exporter: ReportExporter;
  compact?: boolean;
}) {
  const busy = REPORT_EXPORT_FORMATS.some((format) => exporter.isBusy(uuid, format));
  const previewing = exporter.isBusy(uuid, 'preview');

  return (
    <div className="flex flex-wrap items-center gap-2">
      {compact ? null : (
        <button
          type="button"
          onClick={() => void exporter.previewPdf(uuid)}
          disabled={previewing}
          className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md bg-foundation-600 px-3 text-sm font-black text-white transition hover:bg-foundation-900 disabled:cursor-wait disabled:opacity-70"
        >
          {previewing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
          {copy.actions.previewPdf}
        </button>
      )}
      <div
        role="group"
        aria-label={copy.actions.download}
        className="flex min-h-10 w-full items-stretch overflow-hidden rounded-md border border-ink-200 bg-white sm:inline-flex sm:w-auto"
      >
        <span className="inline-flex shrink-0 items-center gap-1.5 border-r border-ink-100 px-2.5 text-xs font-bold uppercase text-ink-500">
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          {/* On phones the icon stands for the label, which screen readers still hear. */}
          <span className={cn('sr-only', !compact && 'sm:not-sr-only')}>
            {copy.actions.download}
          </span>
        </span>
        {REPORT_EXPORT_FORMATS.map((format) => {
          const loading = exporter.isBusy(uuid, format);

          return (
            <button
              key={format}
              type="button"
              onClick={() => void exporter.download(uuid, format)}
              disabled={busy}
              aria-label={`${copy.actions.download} ${copy.exports[format]}`}
              className="focus-ring inline-flex min-w-11 flex-1 items-center justify-center gap-1 px-2.5 text-xs font-black sm:flex-none text-ink-700 transition not-last:border-r not-last:border-ink-100 hover:bg-ink-50 disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              {copy.exports[format]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
