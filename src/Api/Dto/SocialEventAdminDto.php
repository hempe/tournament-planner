<?php

declare(strict_types=1);

namespace TP\Api\Dto;

use TP\Core\Attributes\ArrayOf;

final readonly class SocialEventAdminDto
{
    /**
     * @param MenuDto[] $menuOptions
     * @param MenuDto[] $starterOptions
     * @param TableDto[] $tableOptions
     * @param AdminSocialRegistrationDto[] $registrations
     * @param UserOptionDto[] $availableUsers members not yet registered
     */
    public function __construct(
        public SocialEventSummaryDto $event,
        public ?string $description,
        public ?string $registrationClose,
        public string $menus,
        public string $tables,
        #[ArrayOf(MenuDto::class)] public array $menuOptions,
        #[ArrayOf(TableDto::class)] public array $tableOptions,
        #[ArrayOf(AdminSocialRegistrationDto::class)] public array $registrations,
        #[ArrayOf(UserOptionDto::class)] public array $availableUsers,
        /** Starters comma-separated (for the form) and as options (for the registration editor). */
        public string $starters,
        #[ArrayOf(MenuDto::class)] public array $starterOptions,
    ) {
    }
}
