<?php

namespace App\Services\Reports\Templates;

use App\Models\EducationalNeed;

class FundingGapReport extends ReportTemplate
{
    public function key(): string
    {
        return 'funding-gap';
    }

    public function category(): string
    {
        return 'funding';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.funding_gap';
    }

    public function permissions(): array
    {
        return ['funds.view', 'allocations.view'];
    }

    public function defaultFormat(): string
    {
        return 'Excel';
    }

    public function filters(): array
    {
        return ['region_id', 'school_id', 'academic_year', 'funding_status'];
    }

    public function defaultSort(): array
    {
        return ['funding_gap', 'desc'];
    }

    public function columns(): array
    {
        return [
            'beneficiary_reference' => ['type' => 'text'],
            'beneficiary_name' => ['type' => 'text'],
            'school' => ['type' => 'text'],
            'region' => ['type' => 'text'],
            'need' => ['type' => 'text'],
            'need_type' => ['type' => 'status', 'labels' => 'labels.need_types'],
            'academic_year' => ['type' => 'text'],
            'amount_required' => ['type' => 'amount'],
            'amount_funded' => ['type' => 'amount'],
            'funding_gap' => ['type' => 'amount'],
            'funding_status' => ['type' => 'status', 'labels' => 'labels.report_funding_statuses'],
            'funding_ends_at' => ['type' => 'date'],
        ];
    }

    public function build(array $filters): array
    {
        // Without a funding filter this report lists what is still short of its target.
        $fundingFilter = $filters['funding_status'] ?? 'funding_gap';

        $needs = EducationalNeed::query()
            ->with(['beneficiary:id,internal_id,first_name,last_name,school_id,region_id', 'beneficiary.school:id,name', 'beneficiary.region:id,name'])
            ->when($filters['academic_year'] ?? null, fn ($query, $year) => $query->where('academic_year', $year))
            ->when($filters['region_id'] ?? null, fn ($query, $region) => $query->whereHas('beneficiary', fn ($beneficiary) => $beneficiary->where('region_id', $region)))
            ->when($filters['school_id'] ?? null, fn ($query, $school) => $query->whereHas('beneficiary', fn ($beneficiary) => $beneficiary->where('school_id', $school)))
            ->orderBy('id')
            ->lazy(500);

        $rows = [];

        foreach ($needs as $need) {
            $required = self::amount($need->amount_required);
            $funded = self::amount($need->amount_funded);

            if (! self::matchesFundingStatus($fundingFilter, $required, $funded)) {
                continue;
            }

            $beneficiary = $need->beneficiary;

            $rows[] = [
                'beneficiary_reference' => $beneficiary?->internal_id,
                'beneficiary_name' => $beneficiary ? trim($beneficiary->first_name.' '.$beneficiary->last_name) : null,
                'school' => $beneficiary?->school?->name,
                'region' => $beneficiary?->region?->name,
                'need' => $need->title,
                'need_type' => $need->type,
                'academic_year' => $need->academic_year,
                'amount_required' => $required,
                'amount_funded' => $funded,
                'funding_gap' => self::amount(max(0, $required - $funded)),
                'funding_status' => self::fundingStatus($required, $funded),
                'funding_ends_at' => self::date($need->funding_ends_at),
            ];
        }

        return [
            'rows' => $rows,
            'summary' => [
                self::summary('labels.report_summary.needs', 'number', count($rows)),
                self::summary('labels.report_summary.amount_required', 'amount', self::amount(array_sum(array_column($rows, 'amount_required')))),
                self::summary('labels.report_summary.amount_funded', 'amount', self::amount(array_sum(array_column($rows, 'amount_funded')))),
                self::summary('labels.report_summary.funding_gap', 'amount', self::amount(array_sum(array_column($rows, 'funding_gap')))),
            ],
        ];
    }
}
