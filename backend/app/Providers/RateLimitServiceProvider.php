<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class RateLimitServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Plain throttle:N,1 limits share one counter per address across every
        // route that uses them. Blog reading gets its own, roomier counter: a
        // page and its search, filters and articles add up quickly, and many
        // readers on mobile networks share one address.
        RateLimiter::for('public-blog', fn (Request $request) => Limit::perMinute(120)->by('public-blog|'.$request->ip()));
    }
}
