<?php

namespace App\Services\Reports;

use App\Models\Application;
use App\Models\Beneficiary;
use App\Models\Donation;
use App\Models\EducationalNeed;
use App\Models\Payment;
use App\Models\Region;
use App\Models\ReportRequest;
use App\Models\ReportSnapshot;
use App\Models\School;
use App\Models\User;
use App\Services\Reports\Templates\ReportTemplate;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReportCatalogService
{
    /** Snapshots listed under saved reports on the dashboard. */
    private const SAVED_REPORTS = 12;

    public function __construct(
        private readonly ReportTemplateRegistry $registry,
        private readonly ReportSnapshotService $snapshots,
        private readonly ReportSnapshotPresenter $presenter,
    ) {}

    public function dashboard(User $user): array
    {
        $templates = $this->visibleTemplates($user);

        return [
            'categories' => $this->categories($templates),
            'quick_reports' => $this->visibleQuickReports($user),
            'templates' => $templates,
            'insights' => $this->visibleInsights($user),
            'filter_options' => $this->filterOptions(),
            'queue' => $this->queueFor($user),
            'saved_reports' => $this->savedReports($user),
            'scheduled_reports' => [],
        ];
    }

    /** @return list<array<string, mixed>> */
    public function queueFor(User $user): array
    {
        return $this->presenter->requests(
            ReportRequest::query()
                ->where('requested_by', $user->id)
                ->latest('id')
                ->limit(12)
                ->get(),
        );
    }

    /**
     * The latest snapshots of the reports the user can open, newest first.
     *
     * @return list<array<string, mixed>>
     */
    public function savedReports(User $user): array
    {
        $snapshots = ReportSnapshot::query()
            ->withoutRows()
            ->with('generator:id,name')
            ->whereIn('template_key', array_keys($this->registry->visibleTo($user)))
            ->latest('generated_at')
            ->latest('id')
            ->limit(self::SAVED_REPORTS)
            ->get();

        $latest = $this->presenter->latestVersions($snapshots);

        return $snapshots
            ->map(fn (ReportSnapshot $snapshot) => $this->presenter->snapshot($snapshot, $latest[$snapshot->parameters_hash] ?? null))
            ->values()
            ->all();
    }

    public function createRequest(User $user, array $payload): ReportRequest
    {
        $template = $this->registry->find($payload['template_key'] ?? null);

        if (! $template || ! $this->registry->canAccess($user, $template)) {
            throw ValidationException::withMessages([
                'template_key' => [__('api.reports.template_unavailable')],
            ]);
        }

        $format = (string) ($payload['format'] ?? $template->defaultFormat());

        if (! in_array($format, $template->formats(), true)) {
            throw ValidationException::withMessages([
                'format' => [__('api.reports.format_unavailable')],
            ]);
        }

        $fields = array_values(array_filter($payload['fields'] ?? []));
        $unknown = array_diff($fields, array_keys($template->columns()));

        if ($unknown) {
            throw ValidationException::withMessages([
                'fields' => [__('api.reports.field_unavailable')],
            ]);
        }

        $filters = $this->sanitizeFilters($payload['filters'] ?? []);
        $this->assertAvailableFilters($filters);

        return $this->snapshots->request(
            $user,
            $template,
            $format,
            $this->snapshots->parameters($template, $filters, $fields, $payload['sort'] ?? null),
            (bool) ($payload['regenerate'] ?? false),
            (string) ($payload['source'] ?? 'reports_page'),
        );
    }

    public function requestPayload(ReportRequest $request): array
    {
        $request->loadMissing(['snapshot' => fn ($query) => $query->withoutRows()]);

        return $this->presenter->request($request);
    }

    /** @return list<array<string, mixed>> */
    private function visibleTemplates(User $user): array
    {
        $templates = $this->registry->visibleTo($user);
        $defaults = [];

        foreach ($templates as $key => $template) {
            $defaults[$key] = $this->snapshots->hash($template, $this->snapshots->parameters($template, []));
        }

        // The newest snapshot of each template's standard version (no filters, every column),
        // which the library opens directly, and when the template was last generated at all.
        $standard = ReportSnapshot::query()
            ->withoutRows()
            ->whereIn('parameters_hash', array_values($defaults))
            ->orderByDesc('version')
            ->get()
            ->unique('parameters_hash')
            ->keyBy('parameters_hash');

        $lastGenerated = ReportSnapshot::query()
            ->whereIn('template_key', array_keys($templates))
            ->groupBy('template_key')
            ->selectRaw('template_key, max(generated_at) as generated_at')
            ->pluck('generated_at', 'template_key');

        return array_values(array_map(function (ReportTemplate $template) use ($defaults, $standard, $lastGenerated) {
            $snapshot = $standard->get($defaults[$template->key()]);
            [$sortColumn, $sortDirection] = $template->defaultSort();
            $generated = $lastGenerated->get($template->key());

            return [
                'key' => $template->key(),
                'name' => $template->name(),
                'category' => $template->category(),
                'format' => $template->defaultFormat(),
                'formats' => $template->formats(),
                'filters' => $template->filters(),
                'columns' => array_map(fn (string $column) => [
                    'key' => $column,
                    'label' => ReportValueFormatter::current()->columnLabel($column),
                ], array_keys($template->columns())),
                'default_sort' => ['column' => $sortColumn, 'direction' => $sortDirection],
                'last_generated' => $generated ? Carbon::parse($generated)->toISOString() : null,
                'latest_snapshot' => $snapshot ? [
                    'uuid' => $snapshot->uuid,
                    'version' => $snapshot->version,
                    'generated_at' => $snapshot->generated_at?->toISOString(),
                ] : null,
            ];
        }, $templates));
    }

    private function visibleQuickReports(User $user): array
    {
        return array_values(array_filter($this->quickReports(), fn (array $report) => $user->can($report['permission'])));
    }

    private function visibleInsights(User $user): array
    {
        return array_values(array_filter($this->insights(), fn (array $insight) => $user->can($insight['permission'])));
    }

    private function categories(array $templates): array
    {
        return collect($templates)
            ->groupBy('category')
            ->map(fn ($group, string $category) => [
                'key' => $category,
                'label' => __('labels.report_categories.'.$category),
                'available' => $group->count(),
                'description' => __('labels.report_category_descriptions.'.$category),
            ])
            ->values()
            ->all();
    }

    private function filterOptions(): array
    {
        return [
            'regions' => Region::query()
                ->where(fn ($query) => $query
                    ->whereHas('applications')
                    ->orWhereHas('beneficiaries')
                    ->orWhereHas('schools'))
                ->orderBy('name')
                ->get(['id', 'name', 'code'])
                ->map(fn (Region $region) => [
                    'value' => (string) $region->id,
                    'label' => $region->name,
                    'code' => $region->code,
                ])
                ->values()
                ->all(),
            'schools' => School::query()
                ->where(fn ($query) => $query
                    ->whereHas('applications')
                    ->orWhereHas('beneficiaries')
                    ->orWhereHas('payments'))
                ->orderBy('name')
                ->get(['id', 'name', 'code'])
                ->map(fn (School $school) => [
                    'value' => (string) $school->id,
                    'label' => $school->name,
                    'code' => $school->code,
                ])
                ->values()
                ->all(),
            'academic_years' => EducationalNeed::query()
                ->whereNotNull('academic_year')
                ->select('academic_year')
                ->distinct()
                ->orderByDesc('academic_year')
                ->pluck('academic_year')
                ->map(fn (string $year) => ['value' => $year, 'label' => $year])
                ->values()
                ->all(),
            'support_statuses' => Beneficiary::query()
                ->select('status', DB::raw('count(*) as total'))
                ->groupBy('status')
                ->orderBy('status')
                ->get()
                ->map(function ($row) {
                    $status = $row->status instanceof \BackedEnum
                        ? $row->status->value
                        : (string) $row->status;

                    return [
                        'value' => $status,
                        'label' => __('labels.beneficiary_statuses.'.$status),
                        'count' => (int) $row->total,
                    ];
                })
                ->values()
                ->all(),
            'funding_statuses' => $this->fundingStatusOptions(),
        ];
    }

    private function fundingStatusOptions(): array
    {
        $needs = EducationalNeed::query()
            ->selectRaw('
                sum(case when amount_required > amount_funded then 1 else 0 end) as funding_gap,
                sum(case when amount_funded > 0 and amount_funded < amount_required then 1 else 0 end) as partially_funded,
                sum(case when amount_required > 0 and amount_funded >= amount_required then 1 else 0 end) as fully_funded
            ')
            ->first();

        return collect([
            ['value' => 'funding_gap', 'label' => __('labels.report_funding_statuses.funding_gap'), 'count' => (int) ($needs->funding_gap ?? 0)],
            ['value' => 'partially_funded', 'label' => __('labels.report_funding_statuses.partially_funded'), 'count' => (int) ($needs->partially_funded ?? 0)],
            ['value' => 'fully_funded', 'label' => __('labels.report_funding_statuses.fully_funded'), 'count' => (int) ($needs->fully_funded ?? 0)],
        ])->filter(fn (array $option) => $option['count'] > 0)->values()->all();
    }

    private function assertAvailableFilters(array $filters): void
    {
        $options = $this->filterOptions();
        $errors = [];

        foreach ([
            'region_id' => 'regions',
            'school_id' => 'schools',
            'academic_year' => 'academic_years',
            'support_status' => 'support_statuses',
            'funding_status' => 'funding_statuses',
        ] as $filter => $optionKey) {
            if (! isset($filters[$filter]) || $filters[$filter] === '') {
                continue;
            }

            $available = collect($options[$optionKey])->pluck('value')->all();

            if (! in_array((string) $filters[$filter], $available, true)) {
                $errors["filters.{$filter}"] = [__('api.reports.filter_unavailable')];
            }
        }

        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function sanitizeFilters(array $filters): array
    {
        return Arr::only($filters, [
            'region_id',
            'school_id',
            'academic_year',
            'support_status',
            'funding_status',
        ]);
    }

    private function quickReports(): array
    {
        return [
            ['key' => 'applications-awaiting-review', 'template_key' => 'application-pipeline', 'title' => __('labels.quick_reports.applications_awaiting_review'), 'description' => __('labels.quick_report_descriptions.applications_awaiting_review'), 'category' => 'applications', 'permission' => 'applications.view', 'severity' => 'warning'],
            ['key' => 'children-awaiting-funding', 'template_key' => 'funding-gap', 'title' => __('labels.quick_reports.children_awaiting_funding'), 'description' => __('labels.quick_report_descriptions.children_awaiting_funding'), 'category' => 'funding', 'permission' => 'funds.view', 'severity' => 'danger'],
            ['key' => 'upcoming-school-payments', 'template_key' => 'school-payments', 'title' => __('labels.quick_reports.upcoming_school_payments'), 'description' => __('labels.quick_report_descriptions.upcoming_school_payments'), 'category' => 'payments', 'permission' => 'payments.view', 'severity' => 'warning'],
            ['key' => 'donations-this-month', 'template_key' => 'donor-contributions', 'title' => __('labels.quick_reports.donations_this_month'), 'description' => __('labels.quick_report_descriptions.donations_this_month'), 'category' => 'donations', 'permission' => 'donations.view', 'severity' => 'success'],
            ['key' => 'outstanding-needs', 'template_key' => 'beneficiary-summary', 'title' => __('labels.quick_reports.outstanding_needs'), 'description' => __('labels.quick_report_descriptions.outstanding_needs'), 'category' => 'beneficiaries', 'permission' => 'beneficiaries.view', 'severity' => 'info'],
            ['key' => 'beneficiaries-by-school', 'template_key' => 'schools-by-region', 'title' => __('labels.quick_reports.beneficiaries_by_school'), 'description' => __('labels.quick_report_descriptions.beneficiaries_by_school'), 'category' => 'schools', 'permission' => 'schools.view', 'severity' => 'neutral'],
        ];
    }

    private function insights(): array
    {
        return [
            ['key' => 'review', 'label' => __('labels.report_insights.review'), 'value' => (string) Application::query()->whereIn('status', ['submitted', 'verification_pending', 'review_pending'])->count(), 'tone' => 'warning', 'path' => '/staff/applications', 'permission' => 'applications.view'],
            ['key' => 'gaps', 'label' => __('labels.report_insights.gaps'), 'value' => (string) EducationalNeed::query()->whereColumn('amount_required', '>', 'amount_funded')->count(), 'tone' => 'danger', 'path' => '/staff/beneficiaries', 'permission' => 'beneficiaries.view'],
            ['key' => 'payments', 'label' => __('labels.report_insights.payments'), 'value' => (string) Payment::query()->where('status', 'pending')->count(), 'tone' => 'warning', 'path' => '/staff/funding', 'permission' => 'payments.view'],
            ['key' => 'schools', 'label' => __('labels.report_insights.schools'), 'value' => (string) School::query()->whereHas('payments', fn ($query) => $query->where('status', 'pending'))->count(), 'tone' => 'info', 'path' => '/staff/funding', 'permission' => 'payments.view'],
            ['key' => 'donations', 'label' => __('labels.report_insights.donations'), 'value' => (string) Donation::query()->where('status', 'confirmed')->whereMonth('confirmed_at', now()->month)->count(), 'tone' => 'success', 'path' => '/staff/funding', 'permission' => 'donations.view'],
        ];
    }
}
