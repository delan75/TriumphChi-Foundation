<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ReportRequest;
use App\Models\ReportSnapshot;
use App\Services\Reports\ReportCatalogService;
use App\Services\Reports\ReportSnapshotExporter;
use App\Services\Reports\ReportSnapshotPresenter;
use App\Services\Reports\ReportTemplateRegistry;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ReportController extends Controller
{
    public function __construct(
        private readonly ReportTemplateRegistry $registry,
        private readonly ReportSnapshotPresenter $presenter,
    ) {}

    public function dashboard(Request $request, ReportCatalogService $reports)
    {
        return $this->success(
            $reports->dashboard($request->user()),
            __('api.reports.dashboard_retrieved'),
        );
    }

    public function queue(Request $request, ReportCatalogService $reports)
    {
        return $this->success(
            $reports->queueFor($request->user()),
            __('api.reports.queue_retrieved'),
        );
    }

    public function generate(Request $request, ReportCatalogService $reports)
    {
        $payload = $request->validate([
            'template_key' => ['required', 'string', 'max:120'],
            'format' => ['required', 'string', 'max:20'],
            'filters' => ['sometimes', 'array'],
            'filters.region_id' => ['nullable', 'string', 'max:30'],
            'filters.school_id' => ['nullable', 'string', 'max:30'],
            'filters.academic_year' => ['nullable', 'string', 'max:30'],
            'filters.support_status' => ['nullable', 'string', 'max:60'],
            'filters.funding_status' => ['nullable', 'string', 'max:60'],
            'fields' => ['sometimes', 'array', 'max:40'],
            'fields.*' => ['string', 'max:80'],
            'sort' => ['sometimes', 'nullable', Rule::in(['asc', 'desc'])],
            'regenerate' => ['sometimes', 'boolean'],
            'source' => ['sometimes', 'string', 'max:80'],
        ]);

        try {
            $reportRequest = $reports->createRequest($request->user(), $payload);
        } catch (ValidationException $exception) {
            return $this->validationError(
                $exception->errors(),
                __('api.reports.request_invalid'),
            );
        }

        $data = $reports->requestPayload($reportRequest);

        $message = match (true) {
            $data['reused_snapshot'] => __('api.reports.snapshot_reused'),
            $data['status'] === 'completed' => __('api.reports.request_completed'),
            $data['status'] === 'failed' => __('api.reports.generation_failed'),
            $data['regenerate'] => __('api.reports.regeneration_queued'),
            default => __('api.reports.request_queued'),
        };

        return $this->created($data, $message);
    }

    public function showRequest(Request $request, ReportRequest $reportRequest, ReportCatalogService $reports)
    {
        // A request belongs to the person who made it; the snapshot it points to is shared.
        if ($reportRequest->requested_by !== $request->user()->id) {
            return $this->notFound(__('api.reports.request_not_found'));
        }

        return $this->success(
            $reports->requestPayload($reportRequest),
            __('api.reports.request_retrieved'),
        );
    }

    public function snapshots(Request $request)
    {
        $validated = $request->validate([
            'template_key' => ['sometimes', 'nullable', 'string', 'max:120'],
            'parameters_hash' => ['sometimes', 'nullable', 'string', 'size:64'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        $snapshots = ReportSnapshot::query()
            ->withoutRows()
            ->with('generator:id,name')
            ->whereIn('template_key', array_keys($this->registry->visibleTo($request->user())))
            ->when($validated['template_key'] ?? null, fn ($query, $key) => $query->where('template_key', $key))
            ->when($validated['parameters_hash'] ?? null, fn ($query, $hash) => $query->where('parameters_hash', $hash))
            ->latest('generated_at')
            ->latest('id')
            ->paginate((int) ($validated['per_page'] ?? 15))
            ->withQueryString();

        $latest = $this->presenter->latestVersions($snapshots->getCollection());
        $snapshots->setCollection($snapshots->getCollection()->map(
            fn (ReportSnapshot $snapshot) => $this->presenter->snapshot($snapshot, $latest[$snapshot->parameters_hash] ?? null),
        ));

        return $this->paginated($snapshots, __('api.reports.snapshots_retrieved'));
    }

    public function showSnapshot(Request $request, ReportSnapshot $reportSnapshot)
    {
        if (! $this->canOpen($request, $reportSnapshot)) {
            return $this->forbidden(__('api.reports.snapshot_forbidden'));
        }

        $validated = $request->validate([
            'limit' => ['sometimes', 'integer', 'min:1', 'max:'.ReportSnapshotPresenter::MAX_PREVIEW_ROWS],
        ]);

        $reportSnapshot->loadMissing('generator:id,name');
        $latest = $this->presenter->latestVersions([$reportSnapshot]);

        return $this->success(
            $this->presenter->preview(
                $reportSnapshot,
                (int) ($validated['limit'] ?? 50),
                $latest[$reportSnapshot->parameters_hash] ?? null,
            ),
            __('api.reports.snapshot_retrieved'),
        );
    }

    public function export(Request $request, ReportSnapshot $reportSnapshot, ReportSnapshotExporter $exporter)
    {
        if (! $this->canOpen($request, $reportSnapshot)) {
            return $this->forbidden(__('api.reports.snapshot_forbidden'));
        }

        $validated = $request->validate([
            'format' => ['required', Rule::in(ReportSnapshotExporter::FORMATS)],
            'disposition' => ['sometimes', Rule::in(['inline', 'attachment'])],
        ]);

        $disposition = $validated['disposition'] ?? 'attachment';
        $reportSnapshot->loadMissing('generator:id,name');

        return match ($validated['format']) {
            'pdf' => $exporter->pdf($reportSnapshot, $disposition),
            'xlsx' => ReportSnapshotExporter::xlsxAvailable()
                ? $exporter->xlsx($reportSnapshot)
                : $this->error(__('api.reports.export_unavailable'), 503),
            default => $exporter->csv($reportSnapshot, $disposition),
        };
    }

    /** Snapshots are shared: anyone who may see the report may open any version of it. */
    private function canOpen(Request $request, ReportSnapshot $snapshot): bool
    {
        $template = $this->registry->find($snapshot->template_key);

        return $template !== null && $this->registry->canAccess($request->user(), $template);
    }
}
