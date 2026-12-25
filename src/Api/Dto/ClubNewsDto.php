<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/** The newest post on the club's news page (El Faro): its title and address (also what "seen" is remembered by). */
final readonly class ClubNewsDto
{
    public function __construct(
        public string $title,
        public string $url,
    ) {
    }
}
