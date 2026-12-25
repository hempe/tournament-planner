<?php

declare(strict_types=1);

namespace TP\Api\Dto;

final readonly class RegisterRequest
{
    public function __construct(
        public string $comment,
        /** Ask for one of the limited carts (ignored when the tournament offers none). */
        public ?bool $cart = null,
        /** Join the birdie pool (ignored when the tournament has none). */
        public ?bool $birdiePool = null,
    ) {
    }
}
