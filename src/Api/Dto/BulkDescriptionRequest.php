<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Attributes\ArrayOf;

/** Set the description of several tournaments at once; empty = remove it. */
final readonly class BulkDescriptionRequest
{
    /** @param int[] $eventIds */
    public function __construct(
        #[ArrayOf('int')] public array $eventIds,
        public ?string $description,
    ) {
    }
}
