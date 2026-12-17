<?php

namespace App\Services\Reports\Templates;

use App\Models\Beneficiary;
use App\Models\EducationalNeed;
use App\Models\ImpactUpdate;
use App\Models\Region;
use App\Models\School;

/**
 * Reach and outcomes per region: schools, children supported and graduated, how much of
 * their needs is funded, and how many impact updates were written about them.
 */
class ImpactSummaryReport extends ReportTemplate
{
    /** Children who are receiving support, fully or in part. */
    private const SUPPORTED_STATUSES = ['partially_funded', 'fully_funded', 'active_support'];

    public function key(): string
    {
        return 'impact-summary';
    }

    public function category(): string
    {
        return 'impact';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.impact_summary';
    }

    public function permissions(): array
    {
        return ['impact_updates.view', 'reports.view'];
    }

    public function filters(): array
    {
        return ['region_id', 'academic_year'];
    }

    public function defaultSort(): array
    {
        return ['region', 'asc'];
    }

    public function columns(): array
    {
        return [
            'region' => ['type' => 'text', 'empty' => 'labels.report_summary.unassigned_region'],
            'schools' => ['type' => 'number'],
            'beneficiaries' => ['type' => 'number'],
            'supported_beneficiaries' => ['type' => 'number'],
            'awaiting_sponsorship' => ['type' => 'number'],
            'graduated' => ['type' => 'number'],
            'amount_required' => ['type' => 'amount'],
            'amount_funded' => ['type' => 'amount'],
            'funding_gap' => ['type' => 'amount'],
            'impact_updates' => ['type' => 'number'],
            'published_updates' => ['type' => 'number'],
        ];
    }

    public function build(array $filters): array
    {
        $region = $filters['region_id'] ?? null;
        $year = $filters['academic_year'] ?? null;
        $rows = [];

        // One row per region, keyed by region id (0 for children with no region).
        $row = function (mixed $regionId) use (&$rows): int {
            $key = (int) $regionId;
            $rows[$key] ??= [
                'region_id' => $key,
                'region' => null,
                'schools' => 0,
                'beneficiaries' => 0,
                'supported_beneficiaries' => 0,
                'awaiting_sponsorship' => 0,
                'graduated' => 0,
                'amount_required' => 0.0,
                'amount_funded' => 0.0,
                'funding_gap' => 0.0,
                'impact_updates' => 0,
                'published_updates' => 0,
            ];

            return $key;
        };

        $schools = School::query()
            ->when($region, fn ($query) => $query->where('region_id', $region))
            ->groupBy('region_id')
            ->selectRaw('region_id, count(*) as total')
            ->toBase()
            ->get();

        foreach ($schools as $count) {
            $rows[$row($count->region_id)]['schools'] = (int) $count->total;
        }

        $beneficiaries = Beneficiary::query()
            ->when($region, fn ($query) => $query->where('region_id', $region))
            ->groupBy('region_id', 'status')
            ->selectRaw('region_id, status, count(*) as total')
            ->toBase()
            ->get();

        foreach ($beneficiaries as $count) {
            $target = &$rows[$row($count->region_id)];
            $total = (int) $count->total;
            $target['beneficiaries'] += $total;
            $target['supported_beneficiaries'] += in_array($count->status, self::SUPPORTED_STATUSES, true) ? $total : 0;
            $target['awaiting_sponsorship'] += $count->status === 'awaiting_sponsorship' ? $total : 0;
            $target['graduated'] += $count->status === 'graduated' ? $total : 0;
            unset($target);
        }

        $needs = EducationalNeed::query()
            ->join('beneficiaries', 'beneficiaries.id', '=', 'educational_needs.beneficiary_id')
            ->whereNull('beneficiaries.deleted_at')
            ->when($region, fn ($query) => $query->where('beneficiaries.region_id', $region))
            ->when($year, fn ($query) => $query->where('educational_needs.academic_year', $year))
            ->groupBy('beneficiaries.region_id')
            ->selectRaw('beneficiaries.region_id as region_id, sum(educational_needs.amount_required) as required, sum(educational_needs.amount_funded) as funded')
            ->toBase()
            ->get();

        foreach ($needs as $total) {
            $key = $row($total->region_id);
            $required = self::amount($total->required);
            $funded = self::amount($total->funded);
            $rows[$key]['amount_required'] = $required;
            $rows[$key]['amount_funded'] = $funded;
            $rows[$key]['funding_gap'] = self::amount(max(0, $required - $funded));
        }

        $updates = ImpactUpdate::query()
            ->join('beneficiaries', 'beneficiaries.id', '=', 'impact_updates.beneficiary_id')
            ->whereNull('beneficiaries.deleted_at')
            ->when($region, fn ($query) => $query->where('beneficiaries.region_id', $region))
            ->groupBy('beneficiaries.region_id')
            ->selectRaw('beneficiaries.region_id as region_id, count(*) as total, sum(case when impact_updates.published_at is not null then 1 else 0 end) as published')
            ->toBase()
            ->get();

        foreach ($updates as $count) {
            $key = $row($count->region_id);
            $rows[$key]['impact_updates'] = (int) $count->total;
            $rows[$key]['published_updates'] = (int) $count->published;
        }

        $names = Region::query()->whereIn('id', array_filter(array_keys($rows)))->pluck('name', 'id');

        $rows = array_values(array_map(function (array $row) use ($names) {
            $row['region'] = $row['region_id'] ? $names->get($row['region_id']) : null;
            unset($row['region_id']);

            return $row;
        }, $rows));

        return [
            'rows' => $rows,
            'summary' => [
                self::summary('labels.report_summary.regions', 'number', count(array_filter($rows, fn (array $row) => $row['region'] !== null))),
                self::summary('labels.report_summary.beneficiaries', 'number', array_sum(array_column($rows, 'beneficiaries'))),
                self::summary('labels.report_summary.supported_beneficiaries', 'number', array_sum(array_column($rows, 'supported_beneficiaries'))),
                self::summary('labels.report_summary.graduated', 'number', array_sum(array_column($rows, 'graduated'))),
                self::summary('labels.report_summary.amount_funded', 'amount', self::amount(array_sum(array_column($rows, 'amount_funded')))),
                self::summary('labels.report_summary.impact_updates', 'number', array_sum(array_column($rows, 'impact_updates'))),
            ],
        ];
    }
}
