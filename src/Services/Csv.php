<?php

declare(strict_types=1);

namespace TP\Services;

use TP\Core\Response;

/** CSV downloads for spreadsheets (Excel/Numbers/LibreOffice): UTF-8 with BOM, CRLF, every cell quoted. */
final class Csv
{
    /** A leading = + - @ (or tab/CR) would make a spreadsheet run the cell as a formula: prefix with '. */
    public static function field(string $s): string
    {
        return '"' . str_replace('"', '""', preg_match('/^[=+\-@\t\r]/', $s) ? "'" . $s : $s) . '"';
    }

    /** @param list<list<string>> $rows header first */
    public static function response(array $rows, string $filename): Response
    {
        $lines = array_map(fn(array $row) => implode(',', array_map(self::field(...), $row)), $rows);
        $safeName = preg_replace('/[^A-Za-z0-9_\-.]/', '_', $filename);

        return Response::ok("\xEF\xBB\xBF" . implode("\r\n", $lines), [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="' . $safeName . '"',
        ]);
    }
}
