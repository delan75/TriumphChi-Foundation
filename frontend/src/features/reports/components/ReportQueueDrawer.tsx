import { AlertTriangle, Eye, FileText, Loader2, X } from 'lucide-react';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { cn } from '../../../components/ui/cn';
import type { ReportRequestRecord } from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import { fillCopy, formatReportDate, type ReportsCopy } from '../reportsContent';

const statusTone: Record<string, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  queued: 'warning',
  processing: 'info',
  completed: 'success',
  failed: 'danger',
};

export function ReportQueueDrawer({
  copy,
  locale,
  isOpen,
  isLoading,
  queue,
  onClose,
  onOpen,
}: {
  copy: ReportsCopy;
  locale: Locale;
  isOpen: boolean;
  isLoading: boolean;
  queue: ReportRequestRecord[];
  onClose: () => void;
  /** Opens a request: its snapshot when ready, its progress while it is prepared. */
  onOpen: (request: ReportRequestRecord) => void;
}) {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-queue-title"
    >
      <button
        type="button"
        aria-label={copy.actions.closeQueue}
        className="absolute inset-0 cursor-default bg-ink-950/35"
        onClick={onClose}
      />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-ink-100 bg-white shadow-2xl sm:w-120">
        <header className="flex items-start justify-between gap-4 border-b border-ink-100 p-5">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase text-foundation-700">
              {copy.actions.openQueue}
            </p>
            <h2 id="report-queue-title" className="mt-1 text-xl font-black text-ink-950">
              {copy.sections.queue}
            </h2>
            <p className="mt-2 text-sm leading-6 text-ink-500">{copy.sections.queueDescription}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink-500 transition hover:bg-ink-50 hover:text-ink-900"
            aria-label={copy.actions.closeQueue}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <div className="flex min-h-48 items-center justify-center rounded-md border border-dashed border-ink-200">
              <Loader2
                className="h-6 w-6 animate-spin text-foundation-700"
                aria-label={copy.loading}
              />
            </div>
          ) : queue.length ? (
            <ul className="grid gap-3">
              {queue.map((request) => (
                <li
                  key={request.uuid}
                  className="rounded-md border border-ink-100 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-foundation-50 text-foundation-700">
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="flex flex-wrap justify-end gap-2">
                      {request.status === 'completed' && request.snapshot_version ? (
                        <StatusBadge
                          label={`${request.reused_snapshot ? copy.queue.existingVersion : copy.queue.newVersion} · v${request.snapshot_version}`}
                        />
                      ) : null}
                      <StatusBadge
                        label={request.status_label ?? request.status}
                        tone={statusTone[request.status] ?? 'neutral'}
                      />
                    </div>
                  </div>
                  <h3 className="mt-4 text-sm font-black text-ink-950 wrap-break-word">
                    {request.title}
                  </h3>

                  {request.status === 'queued' || request.status === 'processing' ? (
                    <div className="mt-4">
                      <div className="flex items-center justify-between gap-3 text-xs font-bold text-ink-500">
                        <span>{request.status_label ?? request.status}</span>
                        <span>{request.progress}%</span>
                      </div>
                      <div
                        className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full bg-foundation-600 transition-[width] duration-500"
                          style={{
                            width: `${Math.max(0, Math.min(100, request.progress))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : null}

                  {request.status === 'failed' ? (
                    <p className="mt-3 flex items-start gap-2 text-sm text-red-700">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      {request.error ?? copy.queue.failed}
                    </p>
                  ) : null}

                  <dl className="mt-4 grid gap-2 text-sm">
                    <Line
                      label={copy.queue.queued}
                      value={formatReportDate(request.queued_at, locale)}
                    />
                    {request.completed_at ? (
                      <Line
                        label={copy.queue.completed}
                        value={formatReportDate(request.completed_at, locale)}
                      />
                    ) : null}
                  </dl>

                  {request.status !== 'failed' ? (
                    <button
                      type="button"
                      onClick={() => onOpen(request)}
                      className={cn(
                        'focus-ring mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md px-3 text-sm font-black transition',
                        request.status === 'completed'
                          ? 'bg-foundation-600 text-white hover:bg-foundation-900'
                          : 'border border-ink-200 text-ink-700 hover:bg-ink-50',
                      )}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      {request.status === 'completed' && request.snapshot_version
                        ? `${copy.actions.open} · ${fillCopy(copy.queue.version, { version: request.snapshot_version })}`
                        : copy.actions.open}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-md border border-dashed border-ink-200 p-6 text-sm leading-6 text-ink-500">
              {copy.table.empty}
            </div>
          )}
        </div>
      </aside>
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
