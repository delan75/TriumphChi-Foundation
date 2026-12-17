<!doctype html>
<html lang="{{ $locale }}">
<head>
    <meta charset="utf-8">
    <title>{{ $report['title'] }} · v{{ $report['version'] }}</title>
    @php
        $columnCount = max(1, count($columns));
        $fontSize = $columnCount > 11 ? 7 : ($columnCount > 8 ? 7.5 : 8.5);
    @endphp
    <style>
        @page { margin: 12mm 10mm 14mm 10mm; }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            color: #17211b;
            font-family: "DejaVu Sans", sans-serif;
            font-size: {{ $fontSize }}pt;
            line-height: 1.35;
        }
        .footer {
            position: fixed;
            bottom: -9mm;
            left: 0;
            right: 0;
            color: #6c766d;
            font-size: 7pt;
        }
        .footer .page:after { content: counter(page); }
        .footer table { width: 100%; border-collapse: collapse; }
        .footer td { padding: 0; border: 0; }
        .brand {
            margin: 0;
            color: #2f6b3f;
            font-size: 8pt;
            font-weight: bold;
            letter-spacing: .06em;
            text-transform: uppercase;
        }
        h1 {
            margin: 2px 0 4px;
            color: #123525;
            font-size: 17pt;
            line-height: 1.2;
        }
        .meta { margin: 0 0 10px; color: #4b5a4f; font-size: 8pt; }
        .filters { margin: 0 0 10px; }
        .chip {
            display: inline-block;
            margin: 0 4px 4px 0;
            padding: 2px 7px;
            border: 1px solid #cfe0c8;
            border-radius: 9px;
            background: #f3f8f0;
            font-size: 7.5pt;
        }
        .summary { width: 100%; margin: 0 0 12px; border-collapse: separate; border-spacing: 5px 0; }
        .summary td {
            padding: 6px 8px;
            border: 1px solid #e0e9dc;
            border-radius: 5px;
            background: #fbfdf9;
            vertical-align: top;
        }
        .summary .label { display: block; color: #6c766d; font-size: 7pt; text-transform: uppercase; }
        .summary .value { display: block; margin-top: 2px; color: #123525; font-size: 10.5pt; font-weight: bold; }
        table.data { width: 100%; border-collapse: collapse; }
        table.data thead { display: table-header-group; }
        table.data th {
            padding: 4px 5px;
            border-bottom: 1.5px solid #123525;
            background: #e8f1e4;
            color: #123525;
            font-size: {{ $fontSize - 0.5 }}pt;
            text-align: left;
            vertical-align: bottom;
        }
        table.data td {
            padding: 3px 5px;
            border-bottom: 1px solid #e5ece2;
            vertical-align: top;
            word-wrap: break-word;
        }
        table.data tr { page-break-inside: avoid; }
        table.data tbody tr:nth-child(even) td { background: #fafcf8; }
        .num { text-align: right; white-space: nowrap; }
        .empty { padding: 18px; color: #6c766d; text-align: center; }
        .note { margin-top: 8px; color: #6c766d; font-size: 7.5pt; }
    </style>
</head>
<body>
    <div class="footer">
        <table>
            <tr>
                <td>{{ config('app.name') }} · {{ $report['title'] }} · v{{ $report['version'] }}</td>
                <td style="text-align: center;">{{ __('labels.report_pdf.printed_at', ['date' => $printedAt]) }}</td>
                <td style="text-align: right;">{{ __('labels.report_pdf.page') }} <span class="page"></span></td>
            </tr>
        </table>
    </div>

    <p class="brand">{{ config('app.name') }}</p>
    <h1>{{ $report['title'] }}</h1>
    <p class="meta">
        {{ __('labels.report_pdf.version', ['version' => $report['version']]) }}
        · {{ __('labels.report_pdf.generated_at', ['date' => $generatedAt]) }}
        @if ($report['generated_by'])
            · {{ __('labels.report_pdf.generated_by', ['name' => $report['generated_by']]) }}
        @endif
        · {{ trans_choice('labels.report_pdf.rows', $report['row_count'], ['count' => $format->number($report['row_count'])]) }}
        @if (! $report['is_latest'])
            · {{ __('labels.report_pdf.newer_version', ['version' => $report['latest_version']]) }}
        @endif
    </p>

    <div class="filters">
        @forelse ($report['filters'] as $filter)
            <span class="chip">{{ $filter['label'] }}: <strong>{{ $filter['value'] }}</strong></span>
        @empty
            <span class="chip">{{ __('labels.report_pdf.no_filters') }}</span>
        @endforelse
        @if ($report['sort'])
            <span class="chip">{{ __('labels.report_pdf.sorted_by', ['column' => $report['sort']['label']]) }} {{ $report['sort']['direction'] === 'desc' ? '↓' : '↑' }}</span>
        @endif
    </div>

    @if (count($report['summary']))
        <table class="summary">
            @foreach (array_chunk($report['summary'], 4) as $line)
                <tr>
                    @foreach ($line as $item)
                        <td><span class="label">{{ $item['label'] }}</span><span class="value">{{ $item['value'] }}</span></td>
                    @endforeach
                    @for ($i = count($line); $i < 4; $i++)
                        <td style="border: 0; background: none;"></td>
                    @endfor
                </tr>
            @endforeach
        </table>
    @endif

    <table class="data">
        <thead>
            <tr>
                @foreach ($labels as $index => $label)
                    <th class="{{ in_array($columns[$index]['type'], ['number', 'amount'], true) ? 'num' : '' }}">{{ $label }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @forelse ($rows as $row)
                <tr>
                    @foreach ($row as $index => $value)
                        <td class="{{ in_array($columns[$index]['type'], ['number', 'amount'], true) ? 'num' : '' }}">{{ $value }}</td>
                    @endforeach
                </tr>
            @empty
                <tr><td class="empty" colspan="{{ $columnCount }}">{{ __('labels.report_pdf.no_rows') }}</td></tr>
            @endforelse
        </tbody>
    </table>

    @if ($truncated)
        <p class="note">{{ __('labels.report_pdf.truncated', ['shown' => $format->number(count($rows)), 'total' => $format->number($report['row_count'])]) }}</p>
    @endif
</body>
</html>
