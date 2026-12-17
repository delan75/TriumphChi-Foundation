<?php

use App\Http\Middleware\EnsureAccountIsActive;
use App\Http\Middleware\EnsurePasswordResetNotRequired;
use App\Http\Middleware\ForceJsonResponse;
use App\Http\Middleware\ResolveTokenFromHttpOnlyCookie;
use App\Http\Middleware\SetLocale;
use App\Providers\AuthServiceProvider;
use App\Providers\RateLimitServiceProvider;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use NunoMaduro\Collision\Adapters\Laravel\CollisionServiceProvider;
use Spatie\Permission\PermissionServiceProvider;

$providers = [
    AuthServiceProvider::class,
    RateLimitServiceProvider::class,
];

if (class_exists(CollisionServiceProvider::class)) {
    $providers[] = CollisionServiceProvider::class;
}

if (class_exists(PermissionServiceProvider::class)) {
    $providers[] = PermissionServiceProvider::class;
}

return Application::configure(basePath: dirname(__DIR__))
    ->withProviders($providers)
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->api(prepend: [
            ForceJsonResponse::class,
            ResolveTokenFromHttpOnlyCookie::class,
            SetLocale::class,
        ]);

        $middleware->alias([
            'account.active' => EnsureAccountIsActive::class,
            'password.reset.completed' => EnsurePasswordResetNotRequired::class,
        ]);

        $middleware->prependToPriorityList(AuthenticatesRequests::class, ResolveTokenFromHttpOnlyCookie::class);
        $middleware->appendToPriorityList(AuthenticatesRequests::class, SetLocale::class);
        $middleware->prependToPriorityList(Authorize::class, EnsurePasswordResetNotRequired::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })
    ->create();
