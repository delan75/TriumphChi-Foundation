import {
  CalendarPlus,
  FileText,
  ListChecks,
  Loader2,
  RefreshCcw,
  Save,
  Search,
  Sparkles,
} from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DashboardPanel } from '../../components/staff/DashboardPanel';
import { DashboardResponseModal } from '../../components/staff/DashboardResponseModal';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import type {
  ReportGeneratePayload,
  ReportRequestRecord,
  ReportSnapshotRecord,
} from '../../lib/api';
import { readStoredAuthUser } from '../../lib/auth';
import { isLocale } from '../../lib/i18n';
import { CustomReportBuilder } from './components/CustomReportBuilder';
import { OperationalInsights } from './components/OperationalInsights';
import { SavedReportsPanel, ScheduledReportsPanel } from './components/ReportCollections';
import { ReportCategoryCards } from './components/ReportCategoryCards';
import { ReportLibraryTable, type ReportLibraryAction } from './components/ReportLibraryTable';
import { ReportQueueDrawer } from './components/ReportQueueDrawer';
import { ReportSnapshotViewer, type ReportViewerTarget } from './components/ReportSnapshotViewer';
import { QuickReportsGrid } from './components/QuickReportsGrid';
import { hasPermission } from './reportPermissions';
import {
  reportsContent,
  type OperationalInsight,
  type QuickReport,
  type ReportCategory,
  type ReportCategoryKey,
  type ReportTemplate,
} from './reportsContent';
import { useGenerateReport, useReportDashboard, useReportQueue } from './useReports';

export function ReportsPage() {
  const { locale = 'en' } = useParams();
  const activeLocale = isLocale(locale) ? locale : 'en';
  const copy = reportsContent[activeLocale];
  const user = readStoredAuthUser();
  const permissions = useMemo(() => user?.permissions ?? [], [user?.permissions]);
  const canViewReports = hasPermission(permissions, 'reports.view');
  const [activeCategory, setActiveCategory] = useState<ReportCategoryKey>('all');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [viewer, setViewer] = useState<ReportViewerTarget | null>(null);
  const [busyTemplate, setBusyTemplate] = useState<string | null>(null);
  const libraryRef = useRef<HTMLDivElement | null>(null);
  const savedRef = useRef<HTMLDivElement | null>(null);
  const scheduledRef = useRef<HTMLDivElement | null>(null);
  const reportDashboardQuery = useReportDashboard(canViewReports);
  const reportQueueQuery = useReportQueue(canViewReports);
  const generateReport = useGenerateReport();
  const dashboard = reportDashboardQuery.data;

  const categories = useMemo<ReportCategory[]>(
    () =>
      (dashboard?.categories ?? []).map((category) => ({
        key: category.key as ReportCategoryKey,
        label: category.label,
        available: category.available,
        description: category.description,
      })),
    [dashboard?.categories],
  );

  const quickReports = useMemo<QuickReport[]>(() => {
    const categoryLabels = new Map(categories.map((category) => [category.key, category.label]));

    return (dashboard?.quick_reports ?? []).map((report) => ({
      key: report.key,
      templateKey: report.template_key,
      title: report.title,
      description: report.description,
      category: report.category as ReportCategoryKey,
      categoryLabel: categoryLabels.get(report.category as ReportCategoryKey) ?? report.category,
      permission: report.permission,
      severity: report.severity,
    }));
  }, [categories, dashboard?.quick_reports]);

  const insights = useMemo<OperationalInsight[]>(
    () => dashboard?.insights ?? [],
    [dashboard?.insights],
  );

  const templates = useMemo<ReportTemplate[]>(() => {
    const categoryLabels = new Map(categories.map((category) => [category.key, category.label]));

    return (dashboard?.templates ?? []).map((template) => {
      const category = template.category as ReportCategoryKey;

      return {
        key: template.key,
        name: template.name,
        category,
        categoryLabel: categoryLabels.get(category) ?? template.category,
        format: template.format,
        formats: template.formats,
        filters: template.filters,
        columns: template.columns,
        defaultSort: template.default_sort,
        lastGenerated: template.last_generated ?? null,
        latestSnapshot: template.latest_snapshot ?? null,
      };
    });
  }, [categories, dashboard?.templates]);

  const queue = useMemo(
    () => reportQueueQuery.data ?? dashboard?.queue ?? [],
    [reportQueueQuery.data, dashboard?.queue],
  );
  const pendingCount = queue.filter(
    (request) => request.status === 'queued' || request.status === 'processing',
  ).length;

  const visibleTemplates = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return templates
      .filter((template) => activeCategory === 'all' || template.category === activeCategory)
      .filter((template) => {
        if (!normalizedSearch) {
          return true;
        }

        return [template.name, template.categoryLabel, template.key]
          .join(' ')
          .toLowerCase()
          .includes(normalizedSearch);
      });
  }, [activeCategory, search, templates]);

  /**
   * Sends a request and shows its result. A report that was already generated with the
   * same parameters comes back at once with its saved version; otherwise the viewer
   * follows the request until its snapshot is ready.
   */
  const requestReport = useCallback(
    async (payload: ReportGeneratePayload) => {
      setBusyTemplate(payload.template_key);

      try {
        const request = await generateReport.mutateAsync(payload);
        setViewer({ requestUuid: request.uuid });
      } catch (error) {
        setNotice({
          title: copy.notice.title,
          message: error instanceof Error ? error.message : copy.viewer.failed,
        });
      } finally {
        setBusyTemplate(null);
      }
    },
    [copy.notice.title, copy.viewer.failed, generateReport],
  );

  const handleQuickReport = (report: QuickReport) => {
    const template = templates.find((item) => item.key === report.templateKey);

    void requestReport({
      template_key: report.templateKey,
      format: template?.format ?? 'PDF',
      source: 'quick_report',
    });
  };

  const handleTemplateAction = (report: ReportTemplate, action: ReportLibraryAction) => {
    if (action === 'view' && report.latestSnapshot) {
      setViewer({ snapshotUuid: report.latestSnapshot.uuid });
      return;
    }

    void requestReport({
      template_key: report.key,
      format: report.format,
      regenerate: action === 'regenerate',
      source: action === 'regenerate' ? 'report_library_regenerate' : 'report_library_generate',
    });
  };

  const regenerateSnapshot = (snapshot: ReportSnapshotRecord) => {
    void requestReport({
      template_key: snapshot.template_key,
      format: templates.find((item) => item.key === snapshot.template_key)?.format ?? 'PDF',
      filters: snapshot.parameters.filters,
      fields: snapshot.parameters.columns,
      sort: snapshot.parameters.sort?.direction,
      regenerate: true,
      source: 'report_viewer_regenerate',
    });
  };

  const retryRequest = (request: ReportRequestRecord) => {
    void requestReport({
      template_key: request.template_key,
      format: request.format,
      filters: request.filters,
      fields: request.fields,
      regenerate: request.regenerate,
      source: 'report_viewer_retry',
    });
  };

  const openQueuedRequest = (request: ReportRequestRecord) => {
    setQueueOpen(false);
    setViewer(
      request.snapshot_uuid
        ? { snapshotUuid: request.snapshot_uuid }
        : { requestUuid: request.uuid },
    );
  };

  if (!canViewReports) {
    return (
      <section className="space-y-6">
        <PageHeader title={copy.title} description={copy.description} />
        <DashboardPanel title={copy.accessDeniedTitle}>
          <p className="text-sm leading-6 text-ink-500">{copy.accessDeniedBody}</p>
        </DashboardPanel>
      </section>
    );
  }

  const secondaryButton =
    'focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-4 text-sm font-bold text-ink-700 transition hover:bg-ink-50';

  return (
    <section className="space-y-6">
      <PageHeader
        title={copy.title}
        description={copy.description}
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setQueueOpen(true)} className={secondaryButton}>
              <ListChecks className="h-4 w-4" aria-hidden="true" />
              {copy.actions.openQueue}
              {pendingCount ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-foundation-50 px-2 py-0.5 text-xs text-foundation-700">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  {pendingCount}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() =>
                libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-foundation-600 px-4 text-sm font-bold text-white transition hover:bg-foundation-900"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {copy.generateReport}
            </button>
            <button
              type="button"
              onClick={() =>
                savedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className={secondaryButton}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {copy.savedReports}
            </button>
            <button
              type="button"
              onClick={() =>
                scheduledRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className={secondaryButton}
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              {copy.scheduleReport}
            </button>
          </div>
        }
      />

      <DashboardResponseModal
        isOpen={Boolean(notice)}
        title={notice?.title ?? ''}
        message={notice?.message ?? ''}
        closeLabel={copy.notice.close}
        countdownLabel={copy.notice.countdown}
        pausedLabel={copy.notice.paused}
        onClose={() => setNotice(null)}
      />

      <ReportQueueDrawer
        copy={copy}
        locale={activeLocale}
        isOpen={queueOpen}
        isLoading={reportQueueQuery.isLoading}
        queue={queue}
        onClose={() => setQueueOpen(false)}
        onOpen={openQueuedRequest}
      />

      <ReportSnapshotViewer
        copy={copy}
        locale={activeLocale}
        target={viewer}
        isRegenerating={generateReport.isPending}
        onClose={() => setViewer(null)}
        onOpenSnapshot={(uuid) => setViewer({ snapshotUuid: uuid })}
        onRegenerate={regenerateSnapshot}
        onRetry={retryRequest}
      />

      {reportDashboardQuery.isLoading ? (
        <DashboardPanel title={copy.sections.summary}>
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-ink-500">
            <Loader2 className="h-4 w-4 animate-spin text-foundation-700" aria-hidden="true" />
            {copy.loading}
          </p>
        </DashboardPanel>
      ) : reportDashboardQuery.isError ? (
        <DashboardPanel title={copy.loadFailed}>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-red-700">{reportDashboardQuery.error.message}</p>
            <button
              type="button"
              onClick={() => void reportDashboardQuery.refetch()}
              className={secondaryButton}
            >
              <RefreshCcw className="h-4 w-4" aria-hidden="true" />
              {copy.retry}
            </button>
          </div>
        </DashboardPanel>
      ) : (
        <>
          <DashboardPanel
            title={copy.sections.summary}
            description={copy.sections.summaryDescription}
            bodyClassName="p-4"
          >
            <ReportCategoryCards
              copy={copy}
              categories={categories}
              activeCategory={activeCategory}
              onSelect={setActiveCategory}
            />
          </DashboardPanel>

          <DashboardPanel
            title={copy.sections.insights}
            description={copy.sections.insightsDescription}
            action={<StatusBadge label={`${insights.length}`} tone="warning" />}
            bodyClassName="p-4"
          >
            <OperationalInsights copy={copy} insights={insights} locale={activeLocale} />
          </DashboardPanel>

          <DashboardPanel
            title={copy.sections.quick}
            description={copy.sections.quickDescription}
            bodyClassName="p-4"
          >
            <QuickReportsGrid
              copy={copy}
              reports={quickReports}
              busyTemplate={busyTemplate}
              onGenerate={handleQuickReport}
            />
          </DashboardPanel>

          <div ref={libraryRef} className="scroll-mt-24">
            <DashboardPanel
              title={copy.sections.library}
              description={copy.sections.libraryDescription}
              className="min-w-0"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setActiveCategory('all');
                  }}
                  className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md border border-ink-200 px-3 text-sm font-bold text-ink-700 transition hover:bg-ink-50"
                >
                  <RefreshCcw className="h-4 w-4" aria-hidden="true" />
                  {copy.actions.clear}
                </button>
              }
              bodyClassName="min-w-0 p-4"
            >
              <div className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
                <label className="block">
                  <span className="text-xs font-bold uppercase text-ink-500">
                    {copy.filters.search}
                  </span>
                  <div className="focus-within:ring-focus mt-1 flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-3">
                    <Search className="h-4 w-4 text-ink-400" aria-hidden="true" />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={copy.filters.searchPlaceholder}
                      className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-ink-900 outline-hidden placeholder:text-ink-400"
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase text-ink-500">
                    {copy.filters.category}
                  </span>
                  <select
                    value={activeCategory}
                    onChange={(event) => setActiveCategory(event.target.value as ReportCategoryKey)}
                    className="focus-ring mt-1 min-h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
                  >
                    <option value="all">{copy.filters.all}</option>
                    {categories.map((category) => (
                      <option key={category.key} value={category.key}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <ReportLibraryTable
                copy={copy}
                locale={activeLocale}
                reports={visibleTemplates}
                busyKey={busyTemplate}
                onAction={handleTemplateAction}
              />
            </DashboardPanel>
          </div>

          <DashboardPanel
            title={copy.sections.builder}
            description={copy.sections.builderDescription}
            action={<Sparkles className="h-5 w-5 text-foundation-700" aria-hidden="true" />}
            bodyClassName="p-4"
          >
            <CustomReportBuilder
              key={templates.map((template) => template.key).join('|')}
              copy={copy}
              templates={templates}
              filterOptions={dashboard?.filter_options}
              isWorking={generateReport.isPending}
              onGenerate={(payload) => void requestReport(payload)}
            />
          </DashboardPanel>

          <div className="grid gap-6 xl:grid-cols-2">
            <div ref={savedRef} className="min-w-0 scroll-mt-24">
              <DashboardPanel
                title={copy.sections.saved}
                description={copy.sections.savedDescription}
                bodyClassName="p-4"
              >
                <SavedReportsPanel
                  copy={copy}
                  locale={activeLocale}
                  reports={dashboard?.saved_reports ?? []}
                  onOpen={(uuid) => setViewer({ snapshotUuid: uuid })}
                />
              </DashboardPanel>
            </div>

            <div ref={scheduledRef} className="min-w-0 scroll-mt-24">
              <DashboardPanel
                title={copy.sections.scheduled}
                description={copy.sections.scheduledDescription}
                bodyClassName="p-4"
              >
                <ScheduledReportsPanel copy={copy} reports={[]} />
              </DashboardPanel>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
