<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/** Join (true) or leave (false) the tournament's birdie pool. */
final readonly class BirdiePoolRequest
{
    public function __construct(
        public bool $birdiePool,
    ) {
    }
}
