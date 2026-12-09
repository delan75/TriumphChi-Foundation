<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        VerifyEmail::createUrlUsing(function (User $notifiable): string {
            return URL::temporarySignedRoute(
                'api.v1.auth.email.verify',
                now()->addMinutes((int) config('auth.verification.expire', 60)),
                [
                    'id' => $notifiable->getKey(),
                    'hash' => sha1($notifiable->getEmailForVerification()),
                ],
            );
        });

        ResetPassword::createUrlUsing(function (object $notifiable, string $token): string {
            $frontendUrl = rtrim((string) config('app.frontend_url', 'http://localhost:5173'), '/');
            $supportedLocales = config('localization.supported_locales', ['en', 'fr']);
            $fallbackLocale = (string) config('app.fallback_locale', 'en');
            $request = request();

            $explicitLocale = null;
            if ($request && ($request->headers->has('X-Locale') || $request->query->has('locale'))) {
                $explicitLocale = app()->getLocale();
            } elseif (app()->getLocale() !== $fallbackLocale) {
                $explicitLocale = app()->getLocale();
            }

            $rawLocale = $explicitLocale ?? ($notifiable->preferred_locale ?? app()->getLocale());
            $locale = in_array($rawLocale, $supportedLocales, true) ? $rawLocale : $fallbackLocale;

            $email = method_exists($notifiable, 'getEmailForPasswordReset')
                ? (string) $notifiable->getEmailForPasswordReset()
                : (string) ($notifiable->email ?? '');

            $query = http_build_query([
                'token' => $token,
                'email' => $email,
            ]);

            return "{$frontendUrl}/{$locale}/reset-password?{$query}";
        });

        Gate::before(function (User $user, string $ability): ?bool {
            return $user->hasRole('super_administrator') ? true : null;
        });
    }
}
