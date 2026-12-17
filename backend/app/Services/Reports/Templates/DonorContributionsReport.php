<?php

namespace App\Services\Reports\Templates;

use App\Enums\DonationStatus;
use App\Models\Donation;

/**
 * Confirmed giving per donor and currency. Gifts without a donor record are grouped as
 * anonymous.
 */
class DonorContributionsReport extends ReportTemplate
{
    public function key(): string
    {
        return 'donor-contributions';
    }

    public function category(): string
    {
        return 'donations';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.donor_contributions';
    }

    public function permissions(): array
    {
        return ['donations.view'];
    }

    public function defaultFormat(): string
    {
        return 'CSV';
    }

    public function filters(): array
    {
        return [];
    }

    public function defaultSort(): array
    {
        return ['total_amount', 'desc'];
    }

    public function columns(): array
    {
        return [
            // Gifts without a donor record show as anonymous in the reader's language.
            'donor' => ['type' => 'text', 'empty' => 'labels.report_summary.anonymous_donor'],
            'email' => ['type' => 'text'],
            'donor_type' => ['type' => 'status', 'labels' => 'labels.donor_types'],
            'currency' => ['type' => 'text'],
            'donations' => ['type' => 'number'],
            'total_amount' => ['type' => 'amount'],
            'first_donation' => ['type' => 'date'],
            'last_donation' => ['type' => 'date'],
        ];
    }

    public function build(array $filters): array
    {
        $donations = Donation::query()
            ->with('donor:id,name,email,type')
            ->where('status', DonationStatus::Confirmed->value)
            ->orderBy('id')
            ->lazy(500);

        $groups = [];

        foreach ($donations as $donation) {
            $key = ($donation->donor_id ?? 'anonymous').'|'.$donation->currency;
            $date = self::date($donation->confirmed_at ?? $donation->donated_at);

            $groups[$key] ??= [
                'donor' => $donation->donor?->name,
                'email' => $donation->donor?->email,
                'donor_type' => $donation->donor?->type,
                'currency' => $donation->currency,
                'donations' => 0,
                'total_amount' => 0.0,
                'first_donation' => null,
                'last_donation' => null,
            ];

            $group = &$groups[$key];
            $group['donations']++;
            $group['total_amount'] = self::amount($group['total_amount'] + (float) $donation->amount);

            if ($date && ($group['first_donation'] === null || $date < $group['first_donation'])) {
                $group['first_donation'] = $date;
            }

            if ($date && ($group['last_donation'] === null || $date > $group['last_donation'])) {
                $group['last_donation'] = $date;
            }

            unset($group);
        }

        $rows = array_values($groups);

        return [
            'rows' => $rows,
            'summary' => [
                self::summary('labels.report_summary.donors', 'number', count(array_unique(array_map(
                    fn (array $row) => $row['email'] ?? $row['donor'] ?? 'anonymous',
                    $rows,
                )))),
                self::summary('labels.report_summary.donations', 'number', array_sum(array_column($rows, 'donations'))),
                ...self::currencyTotals('labels.report_summary.confirmed_total', array_map(
                    fn (array $row) => ['currency' => $row['currency'], 'amount' => $row['total_amount']],
                    $rows,
                )),
            ],
        ];
    }
}
