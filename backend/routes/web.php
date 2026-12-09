<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/reset-password/{token?}', function (Request $request, ?string $token = null) {
    $frontendUrl = rtrim((string) config('app.frontend_url', 'http://localhost:5173'), '/');
    $supportedLocales = config('localization.supported_locales', ['en', 'fr']);
    $requestedLocale = $request->query('locale');
    $locale = in_array($requestedLocale, $supportedLocales, true)
        ? $requestedLocale
        : (in_array(app()->getLocale(), $supportedLocales, true) ? app()->getLocale() : 'en');

    $query = http_build_query(array_filter([
        'token' => $token ?? $request->query('token'),
        'email' => $request->query('email'),
    ], fn ($value): bool => is_string($value) && $value !== ''));

    $target = "{$frontendUrl}/{$locale}/reset-password";

    return redirect()->away($query !== '' ? "{$target}?{$query}" : $target);
})->name('password.reset');
