<?php

namespace App\Services\Reports\Templates;

use App\Models\School;

/**
 * Partner schools grouped by region, with how many children each one serves.
 */
class SchoolsByRegionReport extends ReportTemplate
{
    /** Children who are receiving support, fully or in part. */
    private const SUPPORTED_STATUSES = ['partially_funded', 'fully_funded', 'active_support'];

    public function key(): string
    {
        return 'schools-by-region';
    }

    public function category(): string
    {
        return 'schools';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.schools_by_region';
    }

    public function permissions(): array
    {
        return ['schools.view'];
    }

    public function defaultFormat(): string
    {
        return 'Excel';
    }

    public function filters(): array
    {
        return ['region_id', 'school_id'];
    }

    public function defaultSort(): array
    {
        return ['region', 'asc'];
    }

    public function columns(): array
    {
        return [
            'region' => ['type' => 'text', 'empty' => 'labels.report_summary.unassigned_region'],
            'school_code' => ['type' => 'text'],
            'school' => ['type' => 'text'],
            'village' => ['type' => 'text'],
            'verification_status' => ['type' => 'status', 'labels' => 'labels.school_verification_statuses'],
            'beneficiaries' => ['type' => 'number'],
            'supported_beneficiaries' => ['type' => 'number'],
            'awaiting_sponsorship' => ['type' => 'number'],
            'applications' => ['type' => 'number'],
        ];
    }

    public function build(array $filters): array
    {
        $schools = School::query()
            ->with(['region:id,name', 'village:id,name'])
            ->withCount([
                'beneficiaries',
                'beneficiaries as supported_beneficiaries' => fn ($query) => $query->whereIn('status', self::SUPPORTED_STATUSES),
                'beneficiaries as awaiting_sponsorship' => fn ($query) => $query->where('status', 'awaiting_sponsorship'),
                'applications' => fn ($query) => $query->where('status', '!=', 'draft'),
            ])
            ->when($filters['region_id'] ?? null, fn ($query, $region) => $query->where('region_id', $region))
            ->when($filters['school_id'] ?? null, fn ($query, $school) => $query->whereKey($school))
            // Schools come in name order so that the stable sort by region keeps them alphabetical.
            ->orderBy('name')
            ->orderBy('id')
            ->lazy(500);

        $rows = [];

        foreach ($schools as $school) {
            $rows[] = [
                'region' => $school->region?->name,
                'school_code' => $school->code,
                'school' => $school->name,
                'village' => $school->village?->name,
                'verification_status' => self::enumValue($school->verification_status),
                'beneficiaries' => (int) $school->beneficiaries_count,
                'supported_beneficiaries' => (int) $school->supported_beneficiaries,
                'awaiting_sponsorship' => (int) $school->awaiting_sponsorship,
                'applications' => (int) $school->applications_count,
            ];
        }

        return [
            'rows' => $rows,
            'summary' => [
                self::summary('labels.report_summary.schools', 'number', count($rows)),
                self::summary('labels.report_summary.regions', 'number', count(array_unique(array_filter(array_column($rows, 'region'))))),
                self::summary('labels.report_summary.verified_schools', 'number', count(array_filter($rows, fn (array $row) => $row['verification_status'] === 'verified'))),
                self::summary('labels.report_summary.beneficiaries', 'number', array_sum(array_column($rows, 'beneficiaries'))),
            ],
        ];
    }
}
