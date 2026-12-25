<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/** A guest a registered member brings to a social event (the member is the contact, so no email). */
final readonly class SocialMemberGuestRequest
{
    public function __construct(
        public string $firstName,
        public string $lastName,
        public ?int $menuId,
        public ?int $tableId,
        /** Required when the social event offers starters. */
        public ?int $starterId = null,
    ) {
    }
}
