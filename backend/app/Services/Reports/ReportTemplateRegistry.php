<?php

namespace App\Services\Reports;

use App\Models\User;
use App\Services\Reports\Templates\ApplicationPipelineReport;
use App\Services\Reports\Templates\BeneficiarySummaryReport;
use App\Services\Reports\Templates\DonorContributionsReport;
use App\Services\Reports\Templates\FundingGapReport;
use App\Services\Reports\Templates\ImpactSummaryReport;
use App\Services\Reports\Templates\PaymentAuditReport;
use App\Services\Reports\Templates\ReportTemplate;
use App\Services\Reports\Templates\SchoolPaymentsReport;
use App\Services\Reports\Templates\SchoolsByRegionReport;

/**
 * The reports the foundation can generate, and who may see each one.
 */
class ReportTemplateRegistry
{
    /** @var array<string, ReportTemplate> */
    private array $templates = [];

    public function __construct()
    {
        foreach ([
            new BeneficiarySummaryReport,
            new FundingGapReport,
            new SchoolPaymentsReport,
            new ApplicationPipelineReport,
            new DonorContributionsReport,
            new ImpactSummaryReport,
            new SchoolsByRegionReport,
            new PaymentAuditReport,
        ] as $template) {
            $this->templates[$template->key()] = $template;
        }
    }

    /** @return array<string, ReportTemplate> */
    public function all(): array
    {
        return $this->templates;
    }

    public function find(?string $key): ?ReportTemplate
    {
        return $key === null ? null : ($this->templates[$key] ?? null);
    }

    public function canAccess(User $user, ReportTemplate $template): bool
    {
        foreach ($template->permissions() as $permission) {
            if ($user->can($permission)) {
                return true;
            }
        }

        return false;
    }

    /** @return array<string, ReportTemplate> */
    public function visibleTo(User $user): array
    {
        return array_filter($this->templates, fn (ReportTemplate $template) => $this->canAccess($user, $template));
    }
}
