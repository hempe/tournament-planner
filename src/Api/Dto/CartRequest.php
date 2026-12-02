<?php

declare(strict_types=1);

namespace TP\Api\Dto;

/** Take (true) or give back (false) one of the tournament's limited carts. */
final readonly class CartRequest
{
    public function __construct(
        public bool $cart,
    ) {
    }
}
