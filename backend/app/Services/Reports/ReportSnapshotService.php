<?php

namespace App\Services\Reports;

use App\Jobs\GenerateReportSnapshot;
use App\Models\Region;
use App\Models\ReportRequest;
use App\Models\ReportSnapshot;
use App\Models\School;
use App\Models\User;
use App\Services\Reports\Templates\ReportTemplate;
use Illuminate\Database\UniqueConstraintViolationException;
use RuntimeException;

/**
 * Report requests and the snapshots that answer them.
 *
 * A request for parameters that already have a snapshot is answered from the latest one at
 * once. Otherwise, or when the user asks to regenerate, the request is queued and a job
 * stores the next version. Snapshots are never changed, so every earlier version stays
 * available as history.
 */
class ReportSnapshotService
{
    public function __construct(private readonly ReportTemplateRegistry $registry) {}

    /**
     * The parameters that decide a report's content, in a stable form: only the filters the
     * template applies, the chosen columns in the template's order, and the sort.
     *
     * @param  array<string, mixed>  $filters
     * @param  list<string>  $columns
     * @return array{filters: array<string, string>, columns: list<string>, sort: array{column: string, direction: string}}
     */
    public function parameters(ReportTemplate $template, array $filters, array $columns = [], ?string $direction = null): array
    {
        $applied = [];

        foreach ($template->filters() as $filter) {
            $value = $filters[$filter] ?? null;

            if ($value !== null && $value !== '') {
                $applied[$filter] = (string) $value;
            }
        }

        ksort($applied);

        $available = array_keys($template->columns());
        $chosen = array_values(array_filter($available, fn (string $column) => in_array($column, $columns, true)));
        [$sortColumn, $defaultDirection] = $template->defaultSort();

        return [
            'filters' => $applied,
            'columns' => $chosen ?: $available,
            'sort' => [
                'column' => $sortColumn,
                'direction' => in_array($direction, ['asc', 'desc'], true) ? $direction : $defaultDirection,
            ],
        ];
    }

    public function hash(ReportTemplate $template, array $parameters): string
    {
        return hash('sha256', $template->key().'|'.json_encode([
            'filters' => $parameters['filters'],
            'columns' => $parameters['columns'],
            'sort' => $parameters['sort'],
        ]));
    }

    public function latest(string $hash): ?ReportSnapshot
    {
        return ReportSnapshot::query()
            ->withoutRows()
            ->where('parameters_hash', $hash)
            ->orderByDesc('version')
            ->first();
    }

    public function request(
        User $user,
        ReportTemplate $template,
        string $format,
        array $parameters,
        bool $regenerate = false,
        string $source = 'reports_page',
    ): ReportRequest {
        $hash = $this->hash($template, $parameters);
        $latest = $regenerate ? null : $this->latest($hash);
        // A regeneration must not be answered by a snapshot that already existed when it was asked for.
        $after = $regenerate ? (int) ReportSnapshot::query()->where('parameters_hash', $hash)->max('id') : null;
        $now = now();

        $request = ReportRequest::create([
            'requested_by' => $user->id,
            'template_key' => $template->key(),
            'title' => $template->name(),
            'category' => $template->category(),
            'format' => $format,
            'status' => $latest ? 'completed' : 'queued',
            'progress' => $latest ? 100 : 5,
            'filters' => $parameters['filters'],
            'fields' => $parameters['columns'],
            'parameters_hash' => $hash,
            'report_snapshot_id' => $latest?->id,
            'metadata' => [
                'source' => $source,
                'sort' => $parameters['sort'],
                'regenerate' => $regenerate,
                'after_snapshot_id' => $after,
                'reused_snapshot' => $latest !== null,
            ],
            'queued_at' => $now,
            'started_at' => $latest ? $now : null,
            'completed_at' => $latest ? $now : null,
        ]);

        if (! $latest) {
            GenerateReportSnapshot::dispatch($request->id);
        }

        return $request->refresh();
    }

    /**
     * Answers a queued request: from a snapshot made while it waited, or by building the
     * next version. Called by the queue job, which holds the lock for these parameters.
     */
    public function fulfil(ReportRequest $request): ReportRequest
    {
        $template = $this->registry->find($request->template_key)
            ?? throw new RuntimeException("Unknown report template [{$request->template_key}].");

        $regenerate = (bool) ($request->metadata['regenerate'] ?? false);

        // Another request for the same parameters may have produced a snapshot while this
        // one waited. A regeneration only accepts one made after it was asked for.
        $ready = ReportSnapshot::query()
            ->withoutRows()
            ->where('parameters_hash', $request->parameters_hash)
            ->when($regenerate, fn ($query) => $query->where('id', '>', (int) ($request->metadata['after_snapshot_id'] ?? 0)))
            ->orderByDesc('version')
            ->first();

        if ($ready) {
            return $this->complete($request, $ready, reused: true);
        }

        $startedAt = now();
        $request->forceFill(['status' => 'processing', 'progress' => 20, 'started_at' => $startedAt])->save();

        $parameters = [
            'filters' => $request->filters ?? [],
            'columns' => $request->fields ?: array_keys($template->columns()),
            'sort' => $request->metadata['sort'] ?? array_combine(['column', 'direction'], $template->defaultSort()),
        ];

        $result = $template->build($parameters['filters']);
        $request->forceFill(['progress' => 70])->save();

        $definitions = $template->columns();
        $columns = array_map(fn (string $key) => ['key' => $key] + $definitions[$key], $parameters['columns']);
        $rows = array_map(
            fn (array $row) => array_map(fn (string $key) => $row[$key] ?? null, $parameters['columns']),
            $this->sort($result['rows'], $parameters['sort'], $definitions),
        );

        $snapshot = $this->store($request, $template, $parameters, $columns, $rows, $result['summary'] ?? [], $startedAt);

        return $this->complete($request, $snapshot, reused: false);
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @param  array{column: string, direction: string}  $sort
     * @return list<array<string, mixed>>
     */
    private function sort(array $rows, array $sort, array $definitions): array
    {
        $column = $sort['column'];
        $numeric = in_array($definitions[$column]['type'] ?? 'text', ['number', 'amount'], true);
        $direction = $sort['direction'] === 'desc' ? -1 : 1;

        // usort is stable, so rows that tie keep the order the template built them in.
        usort($rows, function (array $a, array $b) use ($column, $numeric, $direction): int {
            $left = $a[$column] ?? null;
            $right = $b[$column] ?? null;

            // Missing values go last whatever the direction.
            if ($left === null || $right === null) {
                return ($left === null) <=> ($right === null);
            }

            $order = $numeric ? ((float) $left <=> (float) $right) : strnatcasecmp((string) $left, (string) $right);

            return $order * $direction;
        });

        return $rows;
    }

    private function store(
        ReportRequest $request,
        ReportTemplate $template,
        array $parameters,
        array $columns,
        array $rows,
        array $summary,
        \DateTimeInterface $generatedAt,
    ): ReportSnapshot {
        $attributes = [
            'template_key' => $template->key(),
            'category' => $template->category(),
            'parameters_hash' => $request->parameters_hash,
            'parameters' => $parameters + ['filter_labels' => $this->filterLabels($parameters['filters'])],
            'columns' => $columns,
            'summary' => $summary,
            'rows' => $rows,
            'row_count' => count($rows),
            'generated_by' => $request->requested_by,
            'report_request_id' => $request->id,
            // The moment the data was read, which is what the snapshot shows.
            'generated_at' => $generatedAt,
        ];

        for ($attempt = 1; ; $attempt++) {
            $version = (int) ReportSnapshot::query()->where('parameters_hash', $request->parameters_hash)->max('version') + 1;

            try {
                return ReportSnapshot::create($attributes + ['version' => $version]);
            } catch (UniqueConstraintViolationException $exception) {
                if ($attempt >= 3) {
                    throw $exception;
                }
            }
        }
    }

    /**
     * Names of the records a report was filtered by, as they were when it was generated.
     *
     * @param  array<string, string>  $filters
     * @return array<string, string>
     */
    private function filterLabels(array $filters): array
    {
        $labels = [];

        if (isset($filters['region_id'])) {
            $labels['region_id'] = Region::query()->whereKey($filters['region_id'])->value('name');
        }

        if (isset($filters['school_id'])) {
            $labels['school_id'] = School::withTrashed()->whereKey($filters['school_id'])->value('name');
        }

        return array_filter($labels);
    }

    private function complete(ReportRequest $request, ReportSnapshot $snapshot, bool $reused): ReportRequest
    {
        $now = now();

        $request->forceFill([
            'status' => 'completed',
            'progress' => 100,
            'report_snapshot_id' => $snapshot->id,
            'started_at' => $request->started_at ?? $now,
            'completed_at' => $now,
            'failed_at' => null,
            'error_message' => null,
            'metadata' => array_merge($request->metadata ?? [], ['reused_snapshot' => $reused]),
        ])->save();

        return $request;
    }

    public function fail(int $requestId, ?\Throwable $exception): void
    {
        ReportRequest::query()
            ->whereKey($requestId)
            ->whereIn('status', ['queued', 'processing'])
            ->update([
                'status' => 'failed',
                'failed_at' => now(),
                'error_message' => $exception ? mb_substr($exception::class.': '.$exception->getMessage(), 0, 500) : null,
                'updated_at' => now(),
            ]);
    }
}
