<?php

namespace App\Services\Reports\Templates;

use App\Enums\ApplicationStatus;
use App\Models\Application;
use Illuminate\Support\Carbon;

class ApplicationPipelineReport extends ReportTemplate
{
    public function key(): string
    {
        return 'application-pipeline';
    }

    public function category(): string
    {
        return 'applications';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.application_pipeline';
    }

    public function permissions(): array
    {
        return ['applications.view'];
    }

    public function filters(): array
    {
        return ['region_id', 'school_id'];
    }

    public function defaultSort(): array
    {
        return ['submitted_at', 'desc'];
    }

    public function columns(): array
    {
        return [
            'application_number' => ['type' => 'text'],
            'applicant' => ['type' => 'text'],
            'gender' => ['type' => 'status', 'labels' => 'labels.genders'],
            'school' => ['type' => 'text'],
            'region' => ['type' => 'text'],
            'status' => ['type' => 'status', 'labels' => 'labels.application_statuses'],
            'source' => ['type' => 'status', 'labels' => 'labels.application_sources'],
            'submitted_at' => ['type' => 'date'],
            'verified_at' => ['type' => 'date'],
            'reviewed_at' => ['type' => 'date'],
            'days_open' => ['type' => 'number'],
        ];
    }

    public function build(array $filters): array
    {
        $applications = Application::query()
            ->with(['school:id,name', 'region:id,name'])
            ->where('status', '!=', ApplicationStatus::Draft->value)
            ->when($filters['region_id'] ?? null, fn ($query, $region) => $query->where('region_id', $region))
            ->when($filters['school_id'] ?? null, fn ($query, $school) => $query->where('school_id', $school))
            ->orderBy('id')
            ->lazy(500);

        $rows = [];
        $statusCounts = [];
        $today = Carbon::today();

        foreach ($applications as $application) {
            $status = self::enumValue($application->status);
            $statusCounts[$status] = ($statusCounts[$status] ?? 0) + 1;
            $closedAt = $application->reviewed_at ?? $today;

            $rows[] = [
                'application_number' => $application->application_number,
                'applicant' => $application->applicant_name,
                'gender' => $application->gender,
                'school' => $application->school?->name,
                'region' => $application->region?->name,
                'status' => $status,
                'source' => $application->source,
                'submitted_at' => self::date($application->submitted_at),
                'verified_at' => self::date($application->verified_at),
                'reviewed_at' => self::date($application->reviewed_at),
                'days_open' => $application->submitted_at
                    ? (int) $application->submitted_at->copy()->startOfDay()->diffInDays($closedAt->copy()->startOfDay())
                    : null,
            ];
        }

        $summary = [self::summary('labels.report_summary.applications', 'number', count($rows))];

        foreach (ApplicationStatus::cases() as $case) {
            if (isset($statusCounts[$case->value])) {
                $summary[] = self::summary('labels.application_statuses.'.$case->value, 'number', $statusCounts[$case->value]);
            }
        }

        return ['rows' => $rows, 'summary' => $summary];
    }
}
