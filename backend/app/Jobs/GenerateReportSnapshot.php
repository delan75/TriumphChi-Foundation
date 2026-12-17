<?php

namespace App\Jobs;

use App\Models\ReportRequest;
use App\Services\Reports\ReportSnapshotService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * Builds the snapshot a report request waits for. Only one generation runs at a time for
 * the same parameters; a request that finds another one running waits for it and then
 * uses its snapshot instead of building the same data twice.
 */
class GenerateReportSnapshot implements ShouldQueue
{
    use Queueable;

    /** Seconds a generation may run. */
    public int $timeout = 600;

    /** A build that throws is not retried: the request is marked failed and can be sent again. */
    public int $maxExceptions = 1;

    public function __construct(public readonly int $reportRequestId) {}

    /** Waiting for another generation of the same report releases the job; it may wait this long. */
    public function retryUntil(): \DateTimeInterface
    {
        return now()->addMinutes(30);
    }

    public function handle(ReportSnapshotService $snapshots): void
    {
        $request = ReportRequest::query()->find($this->reportRequestId);

        if (! $request || ! in_array($request->status, ['queued', 'processing'], true)) {
            return;
        }

        $lock = Cache::lock('report-snapshot:'.$request->parameters_hash, $this->timeout + 60);

        if (! $lock->get()) {
            $this->release(15);

            return;
        }

        try {
            $snapshots->fulfil($request);
        } finally {
            $lock->release();
        }
    }

    public function failed(?Throwable $exception): void
    {
        app(ReportSnapshotService::class)->fail($this->reportRequestId, $exception);
    }
}
