<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUuid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * The data of one report generation, kept as history. A snapshot is never updated:
 * regenerating a report stores the next version for the same parameters instead.
 */
class ReportSnapshot extends Model
{
    use HasPublicUuid;

    public const UPDATED_AT = null;

    protected $fillable = [
        'template_key',
        'category',
        'parameters_hash',
        'version',
        'parameters',
        'columns',
        'summary',
        'rows',
        'row_count',
        'generated_by',
        'report_request_id',
        'generated_at',
    ];

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'parameters' => 'array',
            'columns' => 'array',
            'summary' => 'array',
            'rows' => 'array',
            'row_count' => 'integer',
            'generated_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(function (): never {
            throw new LogicException('Report snapshots are immutable; regenerate the report to add a new version.');
        });
    }

    public function generator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'generated_by');
    }

    public function reportRequest(): BelongsTo
    {
        return $this->belongsTo(ReportRequest::class);
    }

    /**
     * Snapshot listings never need the row data, which can be large.
     */
    public function scopeWithoutRows(Builder $query): Builder
    {
        return $query->select([
            'id', 'uuid', 'template_key', 'category', 'parameters_hash', 'version', 'parameters',
            'columns', 'summary', 'row_count', 'generated_by', 'report_request_id', 'generated_at', 'created_at',
        ]);
    }
}
