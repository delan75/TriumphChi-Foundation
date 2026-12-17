<?php

namespace App\Services\Reports\Templates;

use App\Models\Payment;

/**
 * Payments to schools, one row per school and currency: what is still to be paid and
 * what has already been paid out.
 */
class SchoolPaymentsReport extends ReportTemplate
{
    private const PAID_STATUSES = ['paid', 'confirmed'];

    private const OUTSTANDING_STATUSES = ['draft', 'pending', 'approved'];

    public function key(): string
    {
        return 'school-payments';
    }

    public function category(): string
    {
        return 'payments';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.school_payments';
    }

    public function permissions(): array
    {
        return ['payments.view'];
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
        return ['outstanding_amount', 'desc'];
    }

    public function columns(): array
    {
        return [
            'school_code' => ['type' => 'text'],
            'school' => ['type' => 'text'],
            'region' => ['type' => 'text'],
            'currency' => ['type' => 'text'],
            'payments' => ['type' => 'number'],
            'outstanding_payments' => ['type' => 'number'],
            'outstanding_amount' => ['type' => 'amount'],
            'paid_amount' => ['type' => 'amount'],
            'next_payment_date' => ['type' => 'date'],
            'last_paid_date' => ['type' => 'date'],
        ];
    }

    public function build(array $filters): array
    {
        $payments = Payment::query()
            ->with(['school:id,code,name,region_id', 'school.region:id,name'])
            ->whereNotNull('school_id')
            ->whereNotIn('status', ['cancelled', 'void'])
            ->when($filters['school_id'] ?? null, fn ($query, $school) => $query->where('school_id', $school))
            ->when($filters['region_id'] ?? null, fn ($query, $region) => $query->whereHas('school', fn ($school) => $school->where('region_id', $region)))
            ->orderBy('id')
            ->lazy(500);

        $groups = [];

        foreach ($payments as $payment) {
            $key = $payment->school_id.'|'.$payment->currency;
            $amount = self::amount($payment->amount);
            $date = self::date($payment->payment_date);
            $outstanding = in_array($payment->status, self::OUTSTANDING_STATUSES, true);
            $paid = in_array($payment->status, self::PAID_STATUSES, true);

            $groups[$key] ??= [
                'school_code' => $payment->school?->code,
                'school' => $payment->school?->name,
                'region' => $payment->school?->region?->name,
                'currency' => $payment->currency,
                'payments' => 0,
                'outstanding_payments' => 0,
                'outstanding_amount' => 0.0,
                'paid_amount' => 0.0,
                'next_payment_date' => null,
                'last_paid_date' => null,
            ];

            $group = &$groups[$key];
            $group['payments']++;

            if ($outstanding) {
                $group['outstanding_payments']++;
                $group['outstanding_amount'] = self::amount($group['outstanding_amount'] + $amount);
                if ($date && ($group['next_payment_date'] === null || $date < $group['next_payment_date'])) {
                    $group['next_payment_date'] = $date;
                }
            }

            if ($paid) {
                $group['paid_amount'] = self::amount($group['paid_amount'] + $amount);
                if ($date && ($group['last_paid_date'] === null || $date > $group['last_paid_date'])) {
                    $group['last_paid_date'] = $date;
                }
            }

            unset($group);
        }

        $rows = array_values($groups);

        return [
            'rows' => $rows,
            'summary' => [
                self::summary('labels.report_summary.schools', 'number', count(array_unique(array_column($rows, 'school_code')))),
                self::summary('labels.report_summary.outstanding_payments', 'number', array_sum(array_column($rows, 'outstanding_payments'))),
                ...self::currencyTotals('labels.report_summary.outstanding_amount', array_map(
                    fn (array $row) => ['currency' => $row['currency'], 'amount' => $row['outstanding_amount']],
                    $rows,
                )),
                ...self::currencyTotals('labels.report_summary.paid_amount', array_map(
                    fn (array $row) => ['currency' => $row['currency'], 'amount' => $row['paid_amount']],
                    $rows,
                )),
            ],
        ];
    }
}
