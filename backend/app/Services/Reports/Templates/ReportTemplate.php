<?php

namespace App\Services\Reports\Templates;

use Illuminate\Support\Carbon;

/**
 * One report the foundation can generate. A template builds raw rows (numbers, dates as
 * ISO strings, status values) so that the stored snapshot does not depend on the reader's
 * locale; labels and number formats are applied when the snapshot is shown or exported.
 */
abstract class ReportTemplate
{
    abstract public function key(): string;

    abstract public function category(): string;

    /** Translation key of the report name. */
    abstract public function nameKey(): string;

    /** @return list<string> The user needs at least one of these permissions. */
    abstract public function permissions(): array;

    /**
     * Columns in their default order. Each has a type (text, number, amount, date, datetime,
     * status or boolean); status columns name the translation group of their values, and
     * `empty` names the translation shown for a missing value.
     *
     * @return array<string, array{type: string, labels?: string, empty?: string}>
     */
    abstract public function columns(): array;

    /** @return list<string> The filters this report applies; others are ignored. */
    abstract public function filters(): array;

    /** @return array{0: string, 1: 'asc'|'desc'} Default sort column and direction. */
    abstract public function defaultSort(): array;

    /**
     * @param  array<string, string>  $filters
     * @return array{rows: list<array<string, mixed>>, summary: list<array{label: string, type: string, value: mixed, suffix?: string|null}>}
     */
    abstract public function build(array $filters): array;

    /** @return list<string> */
    public function formats(): array
    {
        return ['PDF', 'Excel', 'CSV'];
    }

    public function defaultFormat(): string
    {
        return 'PDF';
    }

    public function name(): string
    {
        return __($this->nameKey());
    }

    protected static function amount(mixed $value): float
    {
        return round((float) $value, 2);
    }

    protected static function date(mixed $value): ?string
    {
        return $value ? Carbon::parse($value)->toDateString() : null;
    }

    protected static function datetime(mixed $value): ?string
    {
        return $value ? Carbon::parse($value)->toIso8601String() : null;
    }

    protected static function enumValue(mixed $value): ?string
    {
        if ($value instanceof \BackedEnum) {
            return (string) $value->value;
        }

        return $value === null ? null : (string) $value;
    }

    /** The funding state of an amount: fully funded, partially funded or not funded at all. */
    protected static function fundingStatus(float $required, float $funded): ?string
    {
        return match (true) {
            $required <= 0 => null,
            $funded >= $required => 'fully_funded',
            $funded > 0 => 'partially_funded',
            default => 'funding_gap',
        };
    }

    /**
     * The funding_status filter, with the same meaning as its option counts on the report
     * page: "funding gap" covers everything still short of its target.
     */
    protected static function matchesFundingStatus(?string $filter, float $required, float $funded): bool
    {
        return match ($filter) {
            'funding_gap' => $required > $funded,
            'partially_funded' => $funded > 0 && $funded < $required,
            'fully_funded' => $required > 0 && $funded >= $required,
            default => true,
        };
    }

    /** @return array{label: string, type: string, value: mixed, suffix: string|null} */
    protected static function summary(string $labelKey, string $type, mixed $value, ?string $suffix = null): array
    {
        return ['label' => $labelKey, 'type' => $type, 'value' => $value, 'suffix' => $suffix];
    }

    /**
     * Totals per currency, as summary items labelled with the currency code.
     *
     * @param  iterable<array{currency: string|null, amount: float}>  $items
     * @return list<array{label: string, type: string, value: mixed, suffix: string|null}>
     */
    protected static function currencyTotals(string $labelKey, iterable $items): array
    {
        $totals = [];

        foreach ($items as $item) {
            $currency = $item['currency'] ?: '-';
            $totals[$currency] = ($totals[$currency] ?? 0) + $item['amount'];
        }

        ksort($totals);

        return array_map(
            fn (string $currency) => self::summary($labelKey, 'amount', round($totals[$currency], 2), $currency),
            array_keys($totals),
        );
    }
}
