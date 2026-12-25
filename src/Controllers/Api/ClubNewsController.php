<?php

declare(strict_types=1);

namespace TP\Controllers\Api;

use TP\Api\Dto\ClubNewsDto;
use TP\Api\Dto\ClubNewsLatestDto;
use TP\Core\Attributes\Get;
use TP\Core\Attributes\Middleware;
use TP\Core\Attributes\Returns;
use TP\Core\Attributes\RoutePrefix;
use TP\Core\Flavor;
use TP\Core\HttpStatus;
use TP\Core\Request;
use TP\Core\Response;
use TP\Middleware\CsrfMiddleware;
use TP\Services\ClubNews;

#[RoutePrefix('/api/club-news')]
#[Middleware(CsrfMiddleware::class)]
final class ClubNewsController
{
    /**
     * The newest post of the club's news page for the start page's banner; null when none could be read. Public (the
     * news page is). 404 for flavours without a news page.
     */
    #[Get('')]
    #[Returns(ClubNewsLatestDto::class)]
    public function latest(Request $request): Response
    {
        if (Flavor::newsUrl() === null) {
            return Response::apiError('errors.not_found', HttpStatus::NOT_FOUND);
        }
        $latest = ClubNews::latest();

        return Response::json(new ClubNewsLatestDto($latest === null ? null : new ClubNewsDto($latest['title'], $latest['url'])));
    }
}
