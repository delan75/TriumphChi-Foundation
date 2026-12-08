<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;

class AuthTokenService
{
    public function __construct(private readonly AuthAuditLogger $auditLogger)
    {
    }

    public function issueForLogin(
        User $user,
        string $deviceName,
        Request $request,
        string $auditAction = 'login',
    ): array {
        $normalizedDeviceName = $this->normalizeDeviceName($deviceName);

        if (config('auth_security.rotate_tokens_on_login', true)) {
            $user->tokens()->where('name', $normalizedDeviceName)->delete();
        }

        $expiresAt = now()->addDays((int) config('auth_security.token_expiration_days', 30));
        $plainTextToken = $user->createToken($normalizedDeviceName, ['*'], $expiresAt)->plainTextToken;

        $this->auditLogger->log($user, $auditAction, $request, metadata: [
            'device_name' => $normalizedDeviceName,
            'expires_at' => $expiresAt->toISOString(),
        ]);

        return [
            'access_token' => $plainTextToken,
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt->toISOString(),
        ];
    }

    public function cookieName(): string
    {
        return (string) config('auth_security.cookie_name', 'triumphchi_access_token');
    }

    public function attachAuthCookie(
        \Symfony\Component\HttpFoundation\Response $response,
        string $plainTextToken,
        \Illuminate\Http\Request $request,
    ): \Symfony\Component\HttpFoundation\Response {
        $days = max(1, (int) config('auth_security.token_expiration_days', 30));

        $response->headers->setCookie(
            \Symfony\Component\HttpFoundation\Cookie::create(
                name: $this->cookieName(),
                value: $plainTextToken,
                expire: now()->addDays($days),
                path: '/',
                domain: $this->resolveCookieDomain($request),
                secure: $this->resolveCookieSecure($request),
                httpOnly: true,
                raw: false,
                sameSite: $this->resolveCookieSameSite(),
            )
        );

        return $response;
    }

    public function expireAuthCookie(
        \Symfony\Component\HttpFoundation\Response $response,
        \Illuminate\Http\Request $request,
    ): \Symfony\Component\HttpFoundation\Response {
        $response->headers->setCookie(
            \Symfony\Component\HttpFoundation\Cookie::create(
                name: $this->cookieName(),
                value: '',
                expire: 1,
                path: '/',
                domain: $this->resolveCookieDomain($request),
                secure: $this->resolveCookieSecure($request),
                httpOnly: true,
                raw: false,
                sameSite: $this->resolveCookieSameSite(),
            )
        );

        return $response;
    }

    private function resolveCookieDomain(\Illuminate\Http\Request $request): ?string
    {
        $configured = config('auth_security.cookie_domain');
        if (is_string($configured) && trim($configured) !== '') {
            return trim($configured);
        }

        $appHost = strtolower($request->getHost());
        $frontendHost = strtolower((string) parse_url((string) config('app.frontend_url', ''), PHP_URL_HOST));

        if (
            $appHost === '' ||
            $frontendHost === '' ||
            $appHost === $frontendHost ||
            $appHost === 'localhost' ||
            $frontendHost === 'localhost' ||
            filter_var($appHost, FILTER_VALIDATE_IP) !== false ||
            filter_var($frontendHost, FILTER_VALIDATE_IP) !== false
        ) {
            return null;
        }

        $appLabels = array_reverse(explode('.', $appHost));
        $frontendLabels = array_reverse(explode('.', $frontendHost));
        $common = [];
        $limit = min(count($appLabels), count($frontendLabels));

        for ($i = 0; $i < $limit; $i++) {
            if ($appLabels[$i] !== $frontendLabels[$i]) {
                break;
            }
            $common[] = $appLabels[$i];
        }

        if (count($common) < 2) {
            return null;
        }

        return '.' . implode('.', array_reverse($common));
    }

    private function resolveCookieSecure(\Illuminate\Http\Request $request): bool
    {
        $configured = config('auth_security.cookie_secure');
        if ($configured !== null && $configured !== '') {
            return filter_var($configured, FILTER_VALIDATE_BOOLEAN);
        }

        return $request->isSecure();
    }

    private function resolveCookieSameSite(): string
    {
        $sameSite = strtolower((string) config('auth_security.cookie_samesite', 'lax'));

        return in_array($sameSite, ['lax', 'strict', 'none'], true) ? $sameSite : 'lax';
    }

    public function revokeCurrent(User $user, Request $request): void
    {
        $token = $user->currentAccessToken();

        $this->auditLogger->log($user, 'logout', $request, metadata: [
            'token_id' => $token?->id,
        ]);

        $token?->delete();
    }

    public function revokeAll(User $user, Request $request): void
    {
        $tokenCount = $user->tokens()->count();
        $user->tokens()->delete();

        $this->auditLogger->log($user, 'logout_all_devices', $request, metadata: [
            'revoked_tokens' => $tokenCount,
        ]);
    }

    private function normalizeDeviceName(?string $deviceName): string
    {
        $name = trim((string) $deviceName);

        return $name !== '' ? mb_substr($name, 0, 120) : 'api-client';
    }
}
