import { useCallback, useState } from 'react';
import { apiExportReportSnapshot, type ReportExportFormat } from '../../lib/api';

/** Export formats in the order they are offered. */
export const REPORT_EXPORT_FORMATS: ReportExportFormat[] = ['pdf', 'xlsx', 'csv'];

/** The format a template names ("PDF", "Excel", "CSV") as the API serves it. */
export function toExportFormat(format: string | null | undefined): ReportExportFormat {
  const normalized = (format ?? '').toLowerCase();

  if (normalized === 'excel' || normalized === 'xlsx') {
    return 'xlsx';
  }

  return normalized === 'csv' ? 'csv' : 'pdf';
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Downloads a snapshot, or opens its PDF in a new tab. Files are made on request from the
 * stored snapshot; the API needs the session token, so they are fetched rather than linked.
 */
export function useReportExport() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = useCallback(async (uuid: string, format: ReportExportFormat) => {
    setBusy(`${uuid}:${format}`);
    setError(null);

    try {
      const { blob, filename } = await apiExportReportSnapshot(uuid, format, 'attachment');
      saveBlob(blob, filename);
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : String(exception));
    } finally {
      setBusy(null);
    }
  }, []);

  const previewPdf = useCallback(async (uuid: string) => {
    // The tab opens during the click, before the file is fetched, so browsers do not
    // treat it as an unrequested pop-up.
    const tab = window.open('', '_blank');
    setBusy(`${uuid}:preview`);
    setError(null);

    try {
      const { blob, filename } = await apiExportReportSnapshot(uuid, 'pdf', 'inline');
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));

      if (tab && !tab.closed) {
        tab.location.href = url;
      } else {
        saveBlob(blob, filename);
      }

      window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
    } catch (exception) {
      tab?.close();
      setError(exception instanceof Error ? exception.message : String(exception));
    } finally {
      setBusy(null);
    }
  }, []);

  return {
    download,
    previewPdf,
    isBusy: (uuid: string, action: ReportExportFormat | 'preview') => busy === `${uuid}:${action}`,
    error,
    clearError: () => setError(null),
  };
}

export type ReportExporter = ReturnType<typeof useReportExport>;
