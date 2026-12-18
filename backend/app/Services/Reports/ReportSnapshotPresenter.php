<?php

namespace App\Services\Reports;

use App\Models\ReportRequest;
use App\Models\ReportSnapshot;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Snapshots and report requests as the reports page shows them, in the reader's language.
 */
class ReportSnapshotPresenter
{
    /** Rows a preview returns at most; exports always hold every row. */
    public const MAX_PREVIEW_ROWS = 200;

    public function __construct(private readonly ReportTemplateRegistry $registry) {}

    /**
     * The newest version for each set of parameters among the given snapshots.
     *
     * @param  iterable<ReportSnapshot>  $snapshots
     * @return array<string, int>
     */
    public function latestVersions(iterable $snapshots): array
    {
        $hashes = collect($snapshots)->pluck('parameters_hash')->unique()->values();

        if ($hashes->isEmpty()) {
            return [];
        }

        return ReportSnapshot::query()
            ->whereIn('parameters_hash', $hashes)
            ->groupBy('parameters_hash')
            ->selectRaw('parameters_hash, max(version) as latest')
            ->pluck('latest', 'parameters_hash')
            ->map(fn ($version) => (int) $version)
            ->all();
    }

    /** A snapshot without its rows, as listed in the history. */
    public function snapshot(ReportSnapshot $snapshot, ?int $latestVersion = null, ?ReportValueFormatter $format = null): array
    {
        $format ??= ReportValueFormatter::current();
        $template = $this->registry->find($snapshot->template_key);
        $latestVersion ??= $snapshot->version;
        $sort = $snapshot->parameters['sort'] ?? null;

        return [
            'uuid' => $snapshot->uuid,
            'template_key' => $snapshot->template_key,
            'title' => $template?->name() ?? Str::headline($snapshot->template_key),
            'category' => $snapshot->category,
            'version' => $snapshot->version,
            'latest_version' => $latestVersion,
            'is_latest' => $snapshot->version >= $latestVersion,
            'parameters_hash' => $snapshot->parameters_hash,
            'row_count' => $snapshot->row_count,
            'generated_at' => $snapshot->generated_at?->toISOString(),
            'generated_by' => $snapshot->generator?->name,
            'formats' => $template?->formats() ?? ['CSV'],
            'filters' => $this->filters($snapshot, $format),
            // The values the snapshot was generated with, to regenerate it.
            'parameters' => [
                'filters' => (object) ($snapshot->parameters['filters'] ?? []),
                'columns' => $snapshot->parameters['columns'] ?? array_column($snapshot->columns ?? [], 'key'),
                'sort' => $sort,
            ],
            'columns' => array_map(fn (array $column) => [
                'key' => $column['key'],
                'label' => $format->columnLabel($column['key']),
                'type' => $column['type'],
            ], $snapshot->columns ?? []),
            'sort' => $sort ? [
                'column' => $sort['column'],
                'label' => $format->columnLabel($sort['column']),
                'direction' => $sort['direction'],
            ] : null,
            'summary' => array_map(fn (array $item) => $format->summaryItem($item), $snapshot->summary ?? []),
        ];
    }

    /** A snapshot with its first rows as display text, for the preview. */
    public function preview(ReportSnapshot $snapshot, int $limit, ?int $latestVersion = null): array
    {
        $format = ReportValueFormatter::current();
        $limit = max(1, min($limit, self::MAX_PREVIEW_ROWS));
        $columns = $snapshot->columns ?? [];

        $rows = array_map(
            fn (array $row) => array_map(fn (int $index) => $format->display($columns[$index], $row[$index] ?? null), array_keys($columns)),
            array_slice($snapshot->rows ?? [], 0, $limit),
        );

        return $this->snapshot($snapshot, $latestVersion, $format) + [
            'rows' => $rows,
            'rows_shown' => count($rows),
        ];
    }

    /**
     * The filters a snapshot was generated with, as label and value.
     *
     * @return list<array{key: string, label: string, value: string}>
     */
    public function filters(ReportSnapshot $snapshot, ReportValueFormatter $format): array
    {
        $parameters = $snapshot->parameters ?? [];
        $names = $parameters['filter_labels'] ?? [];
        $filters = [];

        foreach ($parameters['filters'] ?? [] as $key => $value) {
            $filters[] = [
                'key' => $key,
                'label' => $format->translate('labels.report_filters.'.$key),
                'value' => match ($key) {
                    'region_id', 'school_id' => $names[$key] ?? (string) $value,
                    'support_status' => $format->status('labels.beneficiary_statuses', (string) $value),
                    'funding_status' => $format->status('labels.report_funding_statuses', (string) $value),
                    default => (string) $value,
                },
            ];
        }

        return $filters;
    }

    /** A report request with the snapshot that answered it, if any. */
    public function request(ReportRequest $request): array
    {
        $template = $this->registry->find($request->template_key);
        $snapshot = $request->relationLoaded('snapshot') ? $request->snapshot : null;

        return [
            'uuid' => $request->uuid,
            'template_key' => $request->template_key,
            'title' => $template?->name() ?? $request->title,
            'category' => $request->category,
            'format' => $request->format,
            'status' => $request->status,
            'status_label' => __('labels.report_request_statuses.'.$request->status),
            'progress' => $request->progress,
            'filters' => $request->filters ?? [],
            'fields' => $request->fields ?? [],
            'regenerate' => (bool) ($request->metadata['regenerate'] ?? false),
            'reused_snapshot' => (bool) ($request->metadata['reused_snapshot'] ?? false),
            'snapshot_uuid' => $snapshot?->uuid,
            'snapshot_version' => $snapshot?->version,
            'error' => $request->status === 'failed' ? __('api.reports.generation_failed') : null,
            'queued_at' => $request->queued_at?->toISOString(),
            'started_at' => $request->started_at?->toISOString(),
            'completed_at' => $request->completed_at?->toISOString(),
            'failed_at' => $request->failed_at?->toISOString(),
        ];
    }

    /**
     * @param  Collection<int, ReportRequest>  $requests
     * @return list<array<string, mixed>>
     */
    public function requests(Collection $requests): array
    {
        $requests->loadMissing(['snapshot' => fn ($query) => $query->withoutRows()]);

        return $requests->map(fn (ReportRequest $request) => $this->request($request))->values()->all();
    }
}
