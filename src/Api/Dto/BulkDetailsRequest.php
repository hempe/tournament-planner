<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Attributes\ArrayOf;

/**
 * Change one detail of several tournaments at once (admin list, "Ändern"). `field` is one of `description`,
 * `startTime`, `location` (text in `value`; empty = remove) or `handicapRelevant` (yes/no in `flag`).
 */
final readonly class BulkDetailsRequest
{
    /** @param int[] $eventIds */
    public function __construct(
        #[ArrayOf('int')] public array $eventIds,
        public string $field,
        public ?string $value = null,
        public ?bool $flag = null,
    ) {
    }
}
