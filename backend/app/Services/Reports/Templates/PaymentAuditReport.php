<?php

namespace App\Services\Reports\Templates;

use App\Models\Payment;

/**
 * Every payment with who approved and disbursed it and whether proof was attached: the
 * trail an auditor follows.
 */
class PaymentAuditReport extends ReportTemplate
{
    private const PAID_STATUSES = ['paid', 'confirmed'];

    public function key(): string
    {
        return 'payment-audit';
    }

    public function category(): string
    {
        return 'payments';
    }

    public function nameKey(): string
    {
        return 'labels.report_templates.payment_audit';
    }

    public function permissions(): array
    {
        return ['payments.view'];
    }

    public function defaultFormat(): string
    {
        return 'CSV';
    }

    public function filters(): array
    {
        return ['region_id', 'school_id'];
    }

    public function defaultSort(): array
    {
        return ['payment_date', 'desc'];
    }

    public function columns(): array
    {
        return [
            'payment_reference' => ['type' => 'text'],
            'payment_date' => ['type' => 'date'],
            'payee_type' => ['type' => 'status', 'labels' => 'labels.payee_types'],
            'payee_name' => ['type' => 'text'],
            'school' => ['type' => 'text'],
            'beneficiary_reference' => ['type' => 'text'],
            'amount' => ['type' => 'amount'],
            'currency' => ['type' => 'text'],
            'method' => ['type' => 'status', 'labels' => 'labels.payment_methods'],
            'status' => ['type' => 'status', 'labels' => 'labels.payment_statuses'],
            'approved_by' => ['type' => 'text'],
            'disbursed_by' => ['type' => 'text'],
            'proof_attached' => ['type' => 'boolean'],
            'recorded_at' => ['type' => 'datetime'],
        ];
    }

    public function build(array $filters): array
    {
        $payments = Payment::query()
            ->with([
                'school:id,name,region_id',
                'beneficiary:id,internal_id',
                'approver:id,name',
                'disburser:id,name',
            ])
            ->when($filters['school_id'] ?? null, fn ($query, $school) => $query->where('school_id', $school))
            ->when($filters['region_id'] ?? null, fn ($query, $region) => $query->whereHas('school', fn ($school) => $school->where('region_id', $region)))
            ->orderBy('id')
            ->lazy(500);

        $rows = [];

        foreach ($payments as $payment) {
            $rows[] = [
                'payment_reference' => $payment->payment_reference,
                'payment_date' => self::date($payment->payment_date),
                'payee_type' => $payment->payee_type,
                'payee_name' => $payment->payee_name,
                'school' => $payment->school?->name,
                'beneficiary_reference' => $payment->beneficiary?->internal_id,
                'amount' => self::amount($payment->amount),
                'currency' => $payment->currency,
                'method' => $payment->method,
                'status' => $payment->status,
                'approved_by' => $payment->approver?->name,
                'disbursed_by' => $payment->disburser?->name,
                'proof_attached' => filled($payment->proof_path),
                'recorded_at' => self::datetime($payment->created_at),
            ];
        }

        $paid = array_filter($rows, fn (array $row) => in_array($row['status'], self::PAID_STATUSES, true));

        return [
            'rows' => $rows,
            'summary' => [
                self::summary('labels.report_summary.payments', 'number', count($rows)),
                self::summary('labels.report_summary.paid_without_proof', 'number', count(array_filter($paid, fn (array $row) => ! $row['proof_attached']))),
                ...self::currencyTotals('labels.report_summary.paid_amount', array_map(
                    fn (array $row) => ['currency' => $row['currency'], 'amount' => $row['amount']],
                    $paid,
                )),
            ],
        ];
    }
}
