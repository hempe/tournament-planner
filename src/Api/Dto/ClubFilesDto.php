<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/**
 * Which PDFs the club has published for the tournament's day (El Faro's tournament calendar). The app opens them via
 * GET /api/events/{id}/club-files/{startlist|results}.
 */
final readonly class ClubFilesDto
{
    public function __construct(
        public bool $startlist,
        public bool $results,
    ) {
    }
}
