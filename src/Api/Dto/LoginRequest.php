<?php

declare(strict_types=1);

namespace TP\Api\Dto;

final readonly class LoginRequest
{
    public function __construct(
        public string $username,
        public string $password,
        /** "Angemeldet bleiben" (default true): keep this device logged in for a year. */
        public ?bool $remember = null,
    ) {
    }
}
