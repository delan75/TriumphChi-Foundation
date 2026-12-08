<?php

namespace App\Http\Middleware;

use App\Services\AuthTokenService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Populates the Authorization Bearer header from the HttpOnly auth cookie
 * when no explicit Bearer token is provided by the client.
 */
class ResolveTokenFromHttpOnlyCookie
{
    public function __construct(private readonly AuthTokenService $tokenService) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->bearerToken()) {
            $cookieToken = $request->cookies->get($this->tokenService->cookieName());

            if (is_string($cookieToken) && trim($cookieToken) !== '') {
                $isSafeMethod = in_array(strtoupper($request->getMethod()), ['GET', 'HEAD', 'OPTIONS'], true);

                if (! $isSafeMethod && $request->header('X-Requested-With') !== 'XMLHttpRequest') {
                    return response()->json([
                        'message' => 'Missing required X-Requested-With header for cookie-authenticated request.',
                    ], Response::HTTP_FORBIDDEN);
                }

                $request->headers->set('Authorization', 'Bearer '.trim($cookieToken));
            }
        }

        return $next($request);
    }
}
