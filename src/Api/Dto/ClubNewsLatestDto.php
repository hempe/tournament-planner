<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/** GET /api/club-news: the newest post, null when the news page couldn't be read (no banner then). */
final readonly class ClubNewsLatestDto
{
    public function __construct(
        public ?ClubNewsDto $latest,
    ) {
    }
}
