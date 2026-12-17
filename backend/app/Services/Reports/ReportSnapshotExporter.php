<?php

namespace App\Services\Reports;

use App\Models\ReportSnapshot;
use DateTimeImmutable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Writer\XLSX\Writer as XlsxWriter;
use Spatie\LaravelPdf\Facades\Pdf;
use Spatie\LaravelPdf\PdfBuilder;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Renders a stored snapshot as PDF, Excel or CSV when it is asked for. Files are never
 * stored: the snapshot is the record, and every export of it shows the same data.
 */
class ReportSnapshotExporter
{
    /** A PDF lists at most this many rows; Excel and CSV always hold every row. */
    public const PDF_ROW_LIMIT = 1000;

    public const FORMATS = ['pdf', 'xlsx', 'csv'];

    public function __construct(private readonly ReportSnapshotPresenter $presenter) {}

    public static function xlsxAvailable(): bool
    {
        return class_exists(\ZipArchive::class);
    }

    public function filename(ReportSnapshot $snapshot, string $extension): string
    {
        return sprintf(
            '%s-v%d-%s.%s',
            $snapshot->template_key,
            $snapshot->version,
            $snapshot->generated_at?->format('Y-m-d') ?? 'report',
            $extension,
        );
    }

    public function csv(ReportSnapshot $snapshot, string $disposition = 'attachment'): StreamedResponse
    {
        $format = ReportValueFormatter::current();
        $columns = $snapshot->columns ?? [];

        $response = response()->streamDownload(function () use ($snapshot, $columns, $format): void {
            $output = fopen('php://output', 'wb');
            // A byte order mark so that spreadsheet programs read the file as UTF-8.
            fwrite($output, "\u{FEFF}");
            fputcsv($output, array_map(fn (array $column) => $format->columnLabel($column['key']), $columns), escape: '');

            foreach ($snapshot->rows ?? [] as $row) {
                fputcsv($output, array_map(
                    fn (int $index) => $this->csvValue($columns[$index], $row[$index] ?? null, $format),
                    array_keys($columns),
                ), escape: '');
            }

            fclose($output);
        }, $this->filename($snapshot, 'csv'), [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ], $disposition === 'inline' ? 'inline' : 'attachment');

        return $response;
    }

    public function xlsx(ReportSnapshot $snapshot): BinaryFileResponse
    {
        $format = ReportValueFormatter::current();
        $columns = $snapshot->columns ?? [];
        $path = tempnam(sys_get_temp_dir(), 'report-');

        $writer = new XlsxWriter;
        $writer->openToFile($path);
        $sheet = $writer->getCurrentSheet();
        $sheet->setName(Str::limit(preg_replace('/[\\\\\/?*:\[\]]/', ' ', $this->presenter->snapshot($snapshot, format: $format)['title']), 28, ''));

        $header = (new Style)->setFontBold()->setBackgroundColor('E8F1E4');
        $writer->addRow(Row::fromValues(array_map(fn (array $column) => $format->columnLabel($column['key']), $columns), $header));

        $styles = array_map(fn (array $column) => match ($column['type']) {
            'amount' => (new Style)->setFormat('#,##0.00'),
            'number' => (new Style)->setFormat('#,##0'),
            'date' => (new Style)->setFormat('yyyy-mm-dd'),
            'datetime' => (new Style)->setFormat('yyyy-mm-dd hh:mm'),
            default => new Style,
        }, $columns);

        foreach ($snapshot->rows ?? [] as $row) {
            $writer->addRow(Row::fromValuesWithStyles(
                array_map(fn (int $index) => $this->xlsxValue($columns[$index], $row[$index] ?? null, $format), array_keys($columns)),
                columnStyles: $styles,
            ));
        }

        $writer->close();

        return response()
            ->download($path, $this->filename($snapshot, 'xlsx'), [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            ])
            ->deleteFileAfterSend();
    }

    public function pdf(ReportSnapshot $snapshot, string $disposition = 'inline'): PdfBuilder
    {
        $format = ReportValueFormatter::current();
        $columns = $snapshot->columns ?? [];
        $rows = array_slice($snapshot->rows ?? [], 0, self::PDF_ROW_LIMIT);

        $pdf = Pdf::view('pdf.report_snapshot', [
            'report' => $this->presenter->snapshot($snapshot, format: $format),
            'locale' => $format->locale(),
            'columns' => $columns,
            'labels' => array_map(fn (array $column) => $format->columnLabel($column['key']), $columns),
            'rows' => array_map(
                fn (array $row) => array_map(fn (int $index) => $format->display($columns[$index], $row[$index] ?? null), array_keys($columns)),
                $rows,
            ),
            'truncated' => $snapshot->row_count > count($rows),
            'generatedAt' => $format->datetime($snapshot->generated_at?->toIso8601String() ?? now()->toIso8601String()),
            'printedAt' => $format->datetime(now()->toIso8601String()),
            'format' => $format,
        ])
            // DomPDF runs in PHP alone; the default Chrome-based driver needs a browser on the server.
            ->driver('dompdf')
            ->format('a4')
            ->margins(12, 10, 14, 10)
            ->name($this->filename($snapshot, 'pdf'));

        if (count($columns) > 6) {
            $pdf->landscape();
        }

        return $disposition === 'attachment' ? $pdf->download() : $pdf->inline();
    }

    /** Raw numbers and ISO dates, so the file sorts and sums; labels for everything else. */
    private function csvValue(array $column, mixed $value, ReportValueFormatter $format): string|int|float
    {
        if ($value === null || $value === '') {
            return isset($column['empty']) ? $format->translate($column['empty']) : '';
        }

        return match ($column['type']) {
            'number', 'amount' => is_numeric($value) ? $value + 0 : (string) $value,
            'date', 'datetime' => (string) $value,
            'status', 'boolean' => $format->display($column, $value),
            default => $this->neutraliseFormula((string) $value),
        };
    }

    private function xlsxValue(array $column, mixed $value, ReportValueFormatter $format): mixed
    {
        if ($value === null || $value === '') {
            return isset($column['empty']) ? $format->translate($column['empty']) : null;
        }

        return match ($column['type']) {
            'number', 'amount' => is_numeric($value) ? $value + 0 : (string) $value,
            'date', 'datetime' => DateTimeImmutable::createFromInterface(Carbon::parse((string) $value)),
            'status', 'boolean' => $format->display($column, $value),
            default => (string) $value,
        };
    }

    /**
     * Text starting with a formula character is prefixed so that a spreadsheet shows it
     * instead of running it.
     */
    private function neutraliseFormula(string $value): string
    {
        return $value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true) ? "'".$value : $value;
    }
}
