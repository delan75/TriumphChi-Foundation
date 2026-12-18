<?php

namespace App\Services\Reports;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Str;

/**
 * Turns the raw values stored in a report snapshot into text for one reader's language.
 * Snapshots keep numbers, ISO dates and status values; this is where they get their
 * labels and their number and date formats.
 */
class ReportValueFormatter
{
    public const EMPTY = '—';

    public function __construct(private readonly string $locale) {}

    public static function current(): self
    {
        return new self(app()->getLocale());
    }

    public function locale(): string
    {
        return $this->locale;
    }

    public function translate(string $key): string
    {
        return (string) __($key, [], $this->locale);
    }

    public function columnLabel(string $column): string
    {
        $key = 'labels.report_columns.'.$column;

        return Lang::has($key, $this->locale) ? $this->translate($key) : Str::headline($column);
    }

    public function number(int|float $value, int $decimals = 0): string
    {
        // French groups thousands with a narrow no-break space and uses a decimal comma.
        [$decimal, $thousands] = $this->locale === 'fr' ? [',', "\u{202F}"] : ['.', ','];

        return number_format($value, $decimals, $decimal, $thousands);
    }

    /** Whole amounts drop the decimals: most of the foundation's money is in XAF. */
    public function amount(int|float $value): string
    {
        return $this->number($value, fmod((float) $value, 1.0) === 0.0 ? 0 : 2);
    }

    public function date(string $value): string
    {
        return Carbon::parse($value)->locale($this->locale)->isoFormat('ll');
    }

    public function datetime(string $value): string
    {
        return Carbon::parse($value)
            ->setTimezone(config('app.display_timezone') ?: config('app.timezone'))
            ->locale($this->locale)
            ->isoFormat('lll');
    }

    /** The label of a status value, or the value made readable when it has none. */
    public function status(?string $group, string $value): string
    {
        $key = $group ? $group.'.'.$value : null;

        return $key && Lang::has($key, $this->locale) ? $this->translate($key) : Str::headline($value);
    }

    public function boolean(bool $value): string
    {
        return $this->translate($value ? 'labels.report_values.yes' : 'labels.report_values.no');
    }

    /**
     * The text shown for one cell.
     *
     * @param  array{type: string, labels?: string, empty?: string}  $column
     */
    public function display(array $column, mixed $value): string
    {
        if ($value === null || $value === '') {
            return isset($column['empty']) ? $this->translate($column['empty']) : self::EMPTY;
        }

        return match ($column['type']) {
            'number' => $this->number((float) $value),
            'amount' => $this->amount((float) $value),
            'date' => $this->date((string) $value),
            'datetime' => $this->datetime((string) $value),
            'status' => $this->status($column['labels'] ?? null, (string) $value),
            'boolean' => $this->boolean((bool) $value),
            default => (string) $value,
        };
    }

    /**
     * A summary item as text, with its currency when it has one.
     *
     * @param  array{label: string, type: string, value: mixed, suffix?: string|null}  $item
     * @return array{label: string, value: string}
     */
    public function summaryItem(array $item): array
    {
        $label = Lang::has($item['label'], $this->locale) ? $this->translate($item['label']) : Str::headline(Str::afterLast($item['label'], '.'));
        $value = $this->display(['type' => $item['type']], $item['value']);

        return [
            'label' => $label,
            'value' => filled($item['suffix'] ?? null) ? $value.' '.$item['suffix'] : $value,
        ];
    }
}
