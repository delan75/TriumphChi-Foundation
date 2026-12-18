<?php

namespace App\Services\Reports\Templates;

use App\Models\Beneficiary;

class BeneficiarySummaryReport extends ReportTemplate
{
    public function key(): string
    {
        return 'beneficiary-summary';
    }

    public function category(): string
    {
        return 'beneficiaries';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.beneficiary_summary';
    }

    public function permissions(): array
    {
        return ['beneficiaries.view'];
    }

    public function filters(): array
    {
        return ['region_id', 'school_id', 'academic_year', 'support_status', 'funding_status'];
    }

    public function defaultSort(): array
    {
        return ['name', 'asc'];
    }

    public function columns(): array
    {
        return [
            'reference' => ['type' => 'text'],
            'name' => ['type' => 'text'],
            'gender' => ['type' => 'status', 'labels' => 'labels.genders'],
            'school' => ['type' => 'text'],
            'region' => ['type' => 'text'],
            'status' => ['type' => 'status', 'labels' => 'labels.beneficiary_statuses'],
            'education_level' => ['type' => 'text'],
            'amount_required' => ['type' => 'amount'],
            'amount_funded' => ['type' => 'amount'],
            'funding_gap' => ['type' => 'amount'],
            'funding_status' => ['type' => 'status', 'labels' => 'labels.report_funding_statuses'],
            'active_sponsorships' => ['type' => 'number'],
            'updated_at' => ['type' => 'date'],
        ];
    }

    public function build(array $filters): array
    {
        $year = $filters['academic_year'] ?? null;
        $fundingFilter = $filters['funding_status'] ?? null;

        $beneficiaries = Beneficiary::query()
            ->with([
                'school:id,name',
                'region:id,name',
                'needs' => fn ($query) => $query
                    ->select(['id', 'beneficiary_id', 'amount_required', 'amount_funded', 'academic_year'])
                    ->when($year, fn ($query) => $query->where('academic_year', $year)),
            ])
            ->withCount(['sponsorships as active_sponsorships' => fn ($query) => $query->where('status', 'active')])
            ->when($filters['region_id'] ?? null, fn ($query, $region) => $query->where('region_id', $region))
            ->when($filters['school_id'] ?? null, fn ($query, $school) => $query->where('school_id', $school))
            ->when($filters['support_status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($year, fn ($query) => $query->whereHas('needs', fn ($needs) => $needs->where('academic_year', $year)))
            ->orderBy('id')
            ->lazy(500);

        $rows = [];

        foreach ($beneficiaries as $beneficiary) {
            $required = self::amount($beneficiary->needs->sum('amount_required'));
            $funded = self::amount($beneficiary->needs->sum('amount_funded'));

            if (! self::matchesFundingStatus($fundingFilter, $required, $funded)) {
                continue;
            }

            $rows[] = [
                'reference' => $beneficiary->internal_id,
                'name' => trim($beneficiary->first_name.' '.$beneficiary->last_name),
                'gender' => $beneficiary->gender,
                'school' => $beneficiary->school?->name,
                'region' => $beneficiary->region?->name,
                'status' => self::enumValue($beneficiary->status),
                'education_level' => $beneficiary->education_level,
                'amount_required' => $required,
                'amount_funded' => $funded,
                'funding_gap' => self::amount(max(0, $required - $funded)),
                'funding_status' => self::fundingStatus($required, $funded),
                'active_sponsorships' => (int) $beneficiary->active_sponsorships,
                'updated_at' => self::date($beneficiary->updated_at),
            ];
        }

        return [
            'rows' => $rows,
            'summary' => [
                self::summary('labels.report_summary.beneficiaries', 'number', count($rows)),
                self::summary('labels.report_summary.amount_required', 'amount', self::amount(array_sum(array_column($rows, 'amount_required')))),
                self::summary('labels.report_summary.amount_funded', 'amount', self::amount(array_sum(array_column($rows, 'amount_funded')))),
                self::summary('labels.report_summary.funding_gap', 'amount', self::amount(array_sum(array_column($rows, 'funding_gap')))),
            ],
        ];
    }
}
