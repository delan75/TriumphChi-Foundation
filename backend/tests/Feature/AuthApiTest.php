<?php

namespace Tests\Feature;

use App\Models\OAuthLoginCode;
use App\Models\User;
use App\Models\UserVerificationOtp;
use App\Notifications\VerificationOtpNotification;
use App\Services\OAuthLoginCodeService;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_pending_account_without_token_or_elevated_permissions(): void
    {
        Notification::fake();

        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'New API User',
            'email' => 'new-api-user@example.org',
            'phone' => '+237600000000',
            'password' => 'secure-password',
            'password_confirmation' => 'secure-password',
            'preferred_locale' => 'fr',
            'device_name' => 'Postman',
        ])->assertCreated()
            ->assertJsonPath('message', 'Registration successful. Please verify your email address before signing in.')
            ->assertJsonPath('token', null)
            ->assertJsonPath('user.email', 'new-api-user@example.org')
            ->assertJsonPath('user.phone', '+237600000000')
            ->assertJsonPath('user.preferred_locale', 'fr')
            ->assertJsonPath('user.status', User::STATUS_PENDING)
            ->assertJsonPath('user.roles', [])
            ->assertJsonPath('user.permissions', []);

        $this->assertDatabaseHas('users', [
            'email' => 'new-api-user@example.org',
            'preferred_locale' => 'fr',
            'registered_via' => 'local',
            'status' => User::STATUS_PENDING,
            'email_verified_at' => null,
        ]);
        $this->assertDatabaseHas('user_auth_providers', [
            'user_id' => $response->json('user.id'),
            'provider' => 'local',
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $response->json('user.id'),
            'action' => 'registered',
        ]);
        $this->assertDatabaseCount('personal_access_tokens', 0);
        Notification::assertSentTo(User::firstWhere('email', 'new-api-user@example.org'), VerifyEmail::class);
        Notification::assertSentTo(User::firstWhere('email', 'new-api-user@example.org'), VerificationOtpNotification::class);
        $this->assertDatabaseHas('user_verification_otps', [
            'user_id' => $response->json('user.id'),
            'channel' => 'email',
            'destination' => 'new-api-user@example.org',
            'consumed_at' => null,
        ]);
    }

    public function test_pending_user_can_verify_account_with_email_otp_and_receive_token(): void
    {
        $user = User::create([
            'name' => 'OTP User',
            'email' => 'otp-user@example.org',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_PENDING,
        ]);

        UserVerificationOtp::create([
            'user_id' => $user->id,
            'channel' => 'email',
            'destination' => $user->email,
            'code_hash' => hash('sha256', '123456'),
            'expires_at' => now()->addMinutes(10),
            'last_sent_at' => now(),
        ]);

        $response = $this->postJson('/api/v1/auth/email/otp/verify', [
            'email' => $user->email,
            'code' => '123456',
            'device_name' => 'Web Client',
        ])->assertOk()
            ->assertJsonPath('message', 'Email address verified successfully.')
            ->assertJsonPath('user.status', User::STATUS_ACTIVE)
            ->assertJsonStructure(['token' => ['access_token', 'expires_at']]);

        $this->assertNotEmpty($response->json('token.access_token'));
        $this->assertTrue($user->fresh()->hasVerifiedEmail());
        $this->assertTrue($user->fresh()->isActive());
        $this->assertNotNull(UserVerificationOtp::first()->consumed_at);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'verification_otp_verified',
        ]);
    }

    public function test_pending_user_can_request_new_email_otp(): void
    {
        Notification::fake();

        $user = User::create([
            'name' => 'Resend User',
            'email' => 'resend-user@example.org',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_PENDING,
        ]);

        $this->postJson('/api/v1/auth/email/otp/resend', [
            'email' => $user->email,
            'channel' => 'email',
        ])->assertOk()
            ->assertJsonPath('message', 'Verification code sent.')
            ->assertJsonPath('data.channel', 'email')
            ->assertJsonPath('data.expires_in_minutes', 10);

        Notification::assertSentTo($user, VerificationOtpNotification::class);
        $this->assertDatabaseHas('user_verification_otps', [
            'user_id' => $user->id,
            'channel' => 'email',
            'destination' => $user->email,
        ]);
    }

    public function test_sms_or_whatsapp_otp_requires_phone_and_configured_channel(): void
    {
        $user = User::create([
            'name' => 'Phone User',
            'email' => 'phone-user@example.org',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_PENDING,
        ]);

        $this->postJson('/api/v1/auth/email/otp/resend', [
            'email' => $user->email,
            'channel' => 'sms',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('channel');

        $user->forceFill(['phone' => '+237600000000'])->save();

        $this->postJson('/api/v1/auth/email/otp/resend', [
            'email' => $user->email,
            'channel' => 'whatsapp',
        ])->assertStatus(503)
            ->assertJsonPath('message', 'This verification channel is not available at the moment. Please use email verification.');
    }

    public function test_pending_user_cannot_login_until_email_is_verified(): void
    {
        $user = User::create([
            'name' => 'Pending User',
            'email' => 'pending-user@example.org',
            'phone' => '+237611111111',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_PENDING,
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'secret-password',
            'device_name' => 'API Client',
        ])->assertConflict()
            ->assertJsonPath('code', 'email_not_verified')
            ->assertJsonPath('data.email', $user->email)
            ->assertJsonPath('data.masked_email', 'pe***@example.org')
            ->assertJsonPath('data.masked_phone', '+237***11')
            ->assertSee('verify your email');

        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'failed_login',
        ]);
    }

    public function test_pending_user_can_correct_verification_contact_without_duplicate_account(): void
    {
        Notification::fake();

        $user = User::create([
            'name' => 'Correction User',
            'email' => 'mistyped@example.org',
            'phone' => '+237622222222',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_PENDING,
        ]);

        $this->postJson('/api/v1/auth/verification/contact', [
            'current_email' => 'mistyped@example.org',
            'password' => 'secret-password',
            'email' => 'corrected@example.org',
            'phone' => '+237633333333',
            'channel' => 'email',
        ])->assertOk()
            ->assertJsonPath('message', 'Your verification details have been updated. A new code has been sent.')
            ->assertJsonPath('data.verification.email', 'corrected@example.org')
            ->assertJsonPath('data.verification.masked_email', 'co***@example.org')
            ->assertJsonPath('data.verification.masked_phone', '+237***33');

        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'email' => 'corrected@example.org',
            'phone' => '+237633333333',
            'status' => User::STATUS_PENDING,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'verification_contact_updated',
        ]);
        Notification::assertSentTo($user->fresh(), VerificationOtpNotification::class);
    }

    public function test_verification_contact_update_requires_correct_password_and_unique_contact_details(): void
    {
        User::create([
            'name' => 'Existing Phone User',
            'email' => 'existing-phone@example.org',
            'phone' => '+237644444444',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_PENDING,
        ]);

        User::create([
            'name' => 'Correction User',
            'email' => 'correction@example.org',
            'phone' => '+237655555555',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_PENDING,
        ]);

        $this->postJson('/api/v1/auth/verification/contact', [
            'current_email' => 'correction@example.org',
            'password' => 'wrong-password',
            'phone' => '+237666666666',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('current_email');

        $this->postJson('/api/v1/auth/verification/contact', [
            'current_email' => 'correction@example.org',
            'password' => 'secret-password',
            'phone' => '+237644444444',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('phone');
    }

    public function test_register_rejects_duplicate_email_addresses(): void
    {
        User::create([
            'name' => 'Existing User',
            'email' => 'existing-user@example.org',
            'phone' => '+237677777777',
            'password' => 'secure-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_ACTIVE,
            'email_verified_at' => now(),
        ]);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Duplicate User',
            'email' => 'existing-user@example.org',
            'password' => 'secure-password',
            'password_confirmation' => 'secure-password',
            'preferred_locale' => 'en',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('email');

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Duplicate Phone User',
            'email' => 'duplicate-phone@example.org',
            'phone' => '+237677777777',
            'password' => 'secure-password',
            'password_confirmation' => 'secure-password',
            'preferred_locale' => 'en',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('phone');
    }

    public function test_role_permission_seeder_creates_verified_super_admin_with_all_permissions(): void
    {
        $this->seed(RolePermissionSeeder::class);

        $admin = User::where('email', 'admin@triumphchi.org')->firstOrFail();

        $this->assertTrue($admin->hasRole('super_administrator'));
        $this->assertTrue($admin->can('beneficiaries.delete'));
        $this->assertTrue($admin->can('permissions.manage'));
        $this->assertTrue($admin->can('future.permission.added.later'));
        $this->assertTrue($admin->getDirectPermissions()->isEmpty());
        $this->assertTrue($admin->roles()->firstOrFail()->hasPermissionTo('contact_messages.view'));
        $this->assertTrue($admin->isActive());
        $this->assertNotNull($admin->email_verified_at);
        $this->assertDatabaseHas('user_auth_providers', [
            'user_id' => $admin->id,
            'provider' => 'local',
        ]);
    }

    public function test_seeded_super_admin_can_login_and_access_protected_routes(): void
    {
        $this->seed(RolePermissionSeeder::class);

        $token = $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@triumphchi.org',
            'password' => 'password',
            'device_name' => 'API Client',
        ])->assertOk()
            ->assertJsonPath('user.roles.0', 'super_administrator')
            ->assertJsonPath('user.permissions.0', 'allocations.create')
            ->assertJsonPath('token.token_type', 'Bearer')
            ->assertJsonStructure(['token' => ['access_token', 'expires_at']])
            ->json('token.access_token');

        $this->withToken($token)
            ->getJson('/api/v1/beneficiaries')
            ->assertOk();
    }

    public function test_user_can_login_receive_permission_context_and_rotate_same_device_token(): void
    {
        $user = $this->createUserWithPermissions();

        $firstResponse = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'secret-password',
            'device_name' => 'Thunder Client',
        ])->assertOk()
            ->assertJsonPath('token.token_type', 'Bearer')
            ->assertJsonPath('user.email', $user->email)
            ->assertJsonPath('user.roles.0', 'ngo_staff')
            ->assertJsonPath('user.permissions.0', 'beneficiaries.view')
            ->assertJsonStructure(['token' => ['access_token', 'expires_at']]);

        $this->assertNotEmpty($firstResponse->json('token.access_token'));
        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->assertNotNull($user->fresh()->last_login_at);

        $secondToken = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'secret-password',
            'device_name' => 'Thunder Client',
        ])->assertOk()
            ->json('token.access_token');

        $this->assertNotSame($firstResponse->json('token.access_token'), $secondToken);
        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->assertDatabaseHas('user_auth_providers', [
            'user_id' => $user->id,
            'provider' => 'local',
        ]);
    }

    public function test_invalid_login_returns_localized_validation_error(): void
    {
        $user = User::create([
            'name' => 'Invalid Login User',
            'email' => 'invalid-login@example.org',
            'password' => 'secret-password',
            'preferred_locale' => 'fr',
            'status' => User::STATUS_ACTIVE,
            'email_verified_at' => now(),
        ]);

        $this->withHeader('Accept-Language', 'fr')
            ->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'wrong-password',
                'device_name' => 'API Client',
            ])->assertUnprocessable()
            ->assertJsonValidationErrors('email')
            ->assertSee('identifiants');
    }

    public function test_api_auth_failures_return_json_without_accept_header(): void
    {
        $user = User::create([
            'name' => 'Plain Client User',
            'email' => 'plain-client@example.org',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_ACTIVE,
            'email_verified_at' => now(),
        ]);

        $this->post('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
        ])->assertUnprocessable()
            ->assertHeader('content-type', 'application/json')
            ->assertJsonValidationErrors('email');

        $this->get('/api/v1/auth/me')
            ->assertUnauthorized()
            ->assertHeader('content-type', 'application/json');
    }

    public function test_login_returns_json_without_accept_header(): void
    {
        $user = $this->createUserWithPermissions();

        $this->post('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'secret-password',
            'device_name' => 'Plain Client',
        ])->assertOk()
            ->assertHeader('content-type', 'application/json')
            ->assertJsonPath('token.token_type', 'Bearer')
            ->assertJsonPath('user.email', $user->email);
    }

    public function test_bearer_token_can_access_me_and_permission_protected_routes(): void
    {
        $user = $this->createUserWithPermissions();
        $token = $this->loginToken($user);

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', $user->email)
            ->assertJsonPath('data.permissions.0', 'beneficiaries.view');

        $this->withToken($token)
            ->getJson('/api/v1/beneficiaries')
            ->assertOk();
    }

    public function test_suspended_account_is_rejected_from_protected_routes(): void
    {
        $user = $this->createUserWithPermissions();
        $token = $this->loginToken($user);

        $user->forceFill(['status' => User::STATUS_SUSPENDED])->save();

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertForbidden()
            ->assertJsonPath('message', 'This account is not active. Please contact support if you believe this is a mistake.');
    }

    public function test_expired_token_is_rejected(): void
    {
        $user = $this->createUserWithPermissions();
        $expiredToken = $user->createToken('expired-client', ['*'], now()->subMinute())->plainTextToken;

        $this->withToken($expiredToken)
            ->getJson('/api/v1/auth/me')
            ->assertUnauthorized();
    }

    public function test_logout_revokes_current_token(): void
    {
        $user = $this->createUserWithPermissions();
        $token = $this->loginToken($user);

        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk()
            ->assertJsonPath('message', 'Current access token revoked.');

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'logout',
        ]);

        auth()->forgetGuards();

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertUnauthorized();
    }

    public function test_logout_all_revokes_every_user_token(): void
    {
        $user = $this->createUserWithPermissions();
        $firstToken = $user->createToken('first-client')->plainTextToken;
        $secondToken = $user->createToken('second-client')->plainTextToken;

        $this->assertDatabaseCount('personal_access_tokens', 2);

        $this->withToken($firstToken)
            ->postJson('/api/v1/auth/logout-all')
            ->assertOk()
            ->assertJsonPath('message', 'All access tokens revoked.');

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'logout_all_devices',
        ]);

        auth()->forgetGuards();

        $this->withToken($secondToken)
            ->getJson('/api/v1/auth/me')
            ->assertUnauthorized();
    }

    public function test_google_redirect_uses_stateless_socialite_flow(): void
    {
        $provider = \Mockery::mock();
        $provider->shouldReceive('stateless')->once()->andReturnSelf();
        $provider->shouldReceive('scopes')
            ->once()
            ->with(['openid', 'profile', 'email'])
            ->andReturnSelf();
        $provider->shouldReceive('with')->once()->with(['hl' => 'en'])->andReturnSelf();
        $provider->shouldReceive('redirect')
            ->once()
            ->andReturn(redirect('https://accounts.google.com/o/oauth2/v2/auth'));

        Socialite::shouldReceive('driver')
            ->once()
            ->with('google')
            ->andReturn($provider);

        $this->get('/api/v1/auth/google/redirect')
            ->assertRedirect('https://accounts.google.com/o/oauth2/v2/auth');
    }

    public function test_facebook_redirect_uses_stateless_socialite_flow(): void
    {
        $provider = \Mockery::mock();
        $provider->shouldReceive('stateless')->once()->andReturnSelf();
        $provider->shouldReceive('scopes')
            ->once()
            ->with(['email'])
            ->andReturnSelf();
        $provider->shouldReceive('redirect')
            ->once()
            ->andReturn(redirect('https://www.facebook.com/v23.0/dialog/oauth'));

        Socialite::shouldReceive('driver')
            ->once()
            ->with('facebook')
            ->andReturn($provider);

        $this->get('/api/v1/auth/facebook/redirect')
            ->assertRedirect('https://www.facebook.com/v23.0/dialog/oauth');
    }

    public function test_facebook_callback_creates_oauth_code_without_exposing_sanctum_token(): void
    {
        $provider = \Mockery::mock();
        $provider->shouldReceive('stateless')->once()->andReturnSelf();
        $provider->shouldReceive('user')
            ->once()
            ->andReturn(SocialiteUser::fake([
                'id' => 'facebook-user-123',
                'name' => 'Facebook User',
                'email' => 'facebook-user@example.org',
                'avatar' => 'https://example.org/facebook-avatar.jpg',
                'verified' => true,
            ]));

        Socialite::shouldReceive('driver')
            ->once()
            ->with('facebook')
            ->andReturn($provider);

        $response = $this->get('/api/v1/auth/facebook/callback');

        $response->assertRedirect();
        $location = $response->headers->get('Location');
        $this->assertStringStartsWith('http://localhost:5173/en/oauth/callback?code=', $location);
        $this->assertStringNotContainsString('token=', $location);
        $this->assertDatabaseHas('users', [
            'email' => 'facebook-user@example.org',
            'registered_via' => 'facebook',
            'status' => User::STATUS_ACTIVE,
        ]);
        $this->assertDatabaseHas('user_auth_providers', [
            'provider' => 'facebook',
            'provider_user_id' => 'facebook-user-123',
            'provider_email' => 'facebook-user@example.org',
        ]);
        $this->assertDatabaseCount('oauth_login_codes', 1);
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_oauth_code_can_be_exchanged_once_for_expiring_access_token(): void
    {
        $user = User::create([
            'name' => 'OAuth User',
            'email' => 'oauth-user@example.org',
            'preferred_locale' => 'en',
            'status' => User::STATUS_ACTIVE,
            'registered_via' => 'facebook',
            'email_verified_at' => now(),
        ]);

        $code = app(OAuthLoginCodeService::class)->create(
            $user,
            'facebook',
            request(),
        );

        $response = $this->postJson('/api/v1/auth/oauth/exchange', [
            'code' => $code,
            'device_name' => 'Web Client',
        ])->assertOk()
            ->assertJsonPath('token.token_type', 'Bearer')
            ->assertJsonPath('user.email', $user->email)
            ->assertJsonStructure(['token' => ['access_token', 'expires_at']]);

        $this->assertNotEmpty($response->json('token.access_token'));
        $this->assertDatabaseCount('personal_access_tokens', 1);
        $this->assertNotNull(OAuthLoginCode::first()->consumed_at);

        $this->postJson('/api/v1/auth/oauth/exchange', [
            'code' => $code,
            'device_name' => 'Web Client',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('code');
    }

    public function test_provider_listing_and_unlinking_preserve_one_sign_in_method(): void
    {
        $user = $this->createUserWithPermissions();
        $user->authProviders()->create(['provider' => 'google', 'provider_user_id' => 'only-google', 'linked_at' => now()]);
        $token = $user->createToken('Web Client')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/auth/social/providers')
            ->assertOk()
            ->assertJsonPath('data.0.provider', 'google');

        $this->withToken($token)
            ->deleteJson('/api/v1/auth/social/google')
            ->assertStatus(422)
            ->assertJsonPath('message', 'At least one sign-in method must remain connected.');

        $this->assertDatabaseHas('user_auth_providers', ['user_id' => $user->id, 'provider' => 'google']);
    }

    public function test_google_redirect_normalises_locale_and_passes_language_hint(): void
    {
        foreach (['fr' => 'fr', 'de' => 'en', 'locale[]=fr' => 'en'] as $query => $expected) {
            $provider = \Mockery::mock();
            $provider->shouldReceive('stateless')->once()->andReturnSelf();
            $provider->shouldReceive('scopes')->once()->with(['openid', 'profile', 'email'])->andReturnSelf();
            $provider->shouldReceive('with')->once()->with(['hl' => $expected])->andReturnSelf();
            $provider->shouldReceive('redirect')->once()->andReturn(redirect('https://accounts.google.com/'));
            Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

            $this->get('/api/v1/auth/google/redirect?'.(str_contains($query, '=') ? $query : 'locale='.$query))
                ->assertRedirect('https://accounts.google.com/');
        }
    }

    public function test_google_callback_creates_verified_account_and_hashed_expiring_code(): void
    {
        $this->travelTo(now()->startOfSecond());
        config(['app.frontend_url' => 'https://foundation.example/', 'auth_security.oauth_code_expiration_minutes' => 5]);
        $this->mockGoogleUser();

        $response = $this->get('/api/v1/auth/google/callback?locale=fr');
        $response->assertRedirect();
        $location = $response->headers->get('Location');
        $this->assertStringStartsWith('https://foundation.example/fr/oauth/callback?', $location);
        parse_str(parse_url($location, PHP_URL_QUERY), $query);
        $this->assertSame(['code', 'new'], array_keys($query));
        $this->assertSame('1', $query['new']);
        $user = User::where('email', 'google@example.org')->firstOrFail();
        $this->assertTrue($user->hasVerifiedEmail());
        $this->assertTrue($user->isActive());
        $this->assertNull($user->password);
        $this->assertSame('google', $user->registered_via);
        $this->assertSame('fr', $user->preferred_locale);
        $this->assertCount(0, $user->roles);
        $this->assertCount(0, $user->getAllPermissions());
        $code = OAuthLoginCode::sole();
        $this->assertSame(hash('sha256', $query['code']), $code->code_hash);
        $this->assertTrue($code->expires_at->equalTo(now()->addMinutes(5)));
        $this->assertNull($code->consumed_at);
        $this->assertSame($user->id, $code->user_id);
        $this->assertDatabaseHas('user_auth_providers', ['user_id' => $user->id, 'provider' => 'google', 'provider_user_id' => 'google-123']);
        $this->assertDatabaseHas('audit_logs', ['user_id' => $user->id, 'action' => 'oauth_registered']);
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_google_callback_rejects_missing_identity_and_unverified_email_without_side_effects(): void
    {
        config(['app.frontend_url' => 'https://foundation.example']);
        foreach ([['id' => null], ['email' => null], ['email_verified' => false], ['email_verified' => null]] as $attributes) {
            $this->mockGoogleUser($attributes);
            $error = array_key_exists('email_verified', $attributes) ? 'email_not_verified' : 'email_required';
            $this->get('/api/v1/auth/google/callback?locale=fr')
                ->assertRedirect('https://foundation.example/fr/login?error='.$error);
            $this->assertDatabaseCount('users', 0);
            $this->assertDatabaseCount('user_auth_providers', 0);
            $this->assertDatabaseCount('oauth_login_codes', 0);
            $this->assertDatabaseCount('personal_access_tokens', 0);
        }
    }

    public function test_google_callback_handles_provider_exception_with_localised_error_redirect(): void
    {
        config(['app.frontend_url' => 'https://foundation.example']);
        $provider = \Mockery::mock();
        $provider->shouldReceive('stateless')->once()->andReturnSelf();
        $provider->shouldReceive('user')->once()->andThrow(new \RuntimeException('Provider unavailable'));
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);
        $this->get('/api/v1/auth/google/callback?locale=fr')
            ->assertRedirect('https://foundation.example/fr/login?error=oauth_failed');
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('oauth_login_codes', 0);
    }

    public function test_google_callback_links_pending_account_and_preserves_account_locale(): void
    {
        config(['app.frontend_url' => 'https://foundation.example']);
        $user = User::create(['name' => 'Pending', 'email' => 'google@example.org', 'password' => 'secret-password', 'status' => User::STATUS_PENDING, 'preferred_locale' => 'fr']);
        $password = $user->password;
        $this->mockGoogleUser();
        $response = $this->get('/api/v1/auth/google/callback?locale=en')->assertRedirect();
        $this->assertStringStartsWith('https://foundation.example/fr/oauth/callback?code=', $response->headers->get('Location'));
        $this->assertStringNotContainsString('new=', $response->headers->get('Location'));
        $this->assertDatabaseCount('users', 1);
        $this->assertTrue($user->fresh()->isActive());
        $this->assertTrue($user->fresh()->hasVerifiedEmail());
        $this->assertSame($password, $user->fresh()->password);
        $this->assertDatabaseHas('audit_logs', ['user_id' => $user->id, 'action' => 'oauth_provider_linked']);
    }

    public function test_oauth_exchange_rejects_unknown_expired_and_inactive_account_codes(): void
    {
        $user = $this->createUserWithPermissions();
        $service = app(OAuthLoginCodeService::class);
        $this->postJson('/api/v1/auth/oauth/exchange', ['code' => 'unknown'])->assertUnprocessable()->assertJsonValidationErrors('code');
        $code = $service->create($user, 'google', request());
        OAuthLoginCode::sole()->update(['expires_at' => now()->subSecond()]);
        $this->postJson('/api/v1/auth/oauth/exchange', ['code' => $code])->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->assertNull(OAuthLoginCode::sole()->consumed_at);
        $code = $service->create($user, 'google', request());
        $user->update(['status' => User::STATUS_SUSPENDED]);
        $this->postJson('/api/v1/auth/oauth/exchange', ['code' => $code])->assertForbidden();
        $this->assertNotNull(OAuthLoginCode::sole()->consumed_at);
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertNull($user->fresh()->last_login_at);
    }

    public function test_login_and_oauth_issue_httponly_cookie_and_logout_expires_cookie(): void
    {
        $user = $this->createUserWithPermissions();
        $cookieName = (string) config('auth_security.cookie_name', 'triumphchi_access_token');

        $loginResponse = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'secret-password',
            'device_name' => 'Browser Session',
        ])->assertOk();

        $token = $loginResponse->json('token.access_token');
        $authCookie = collect($loginResponse->headers->getCookies())
            ->first(fn ($cookie) => $cookie->getName() === $cookieName);

        $this->assertNotNull($authCookie);
        $this->assertSame($token, $authCookie->getValue());
        $this->assertTrue($authCookie->isHttpOnly());
        $this->assertSame('lax', strtolower((string) $authCookie->getSameSite()));

        // Read-only API calls authenticate via the HttpOnly cookie without a Bearer header
        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', $user->email);

        // State-changing cookie-only calls require X-Requested-With: XMLHttpRequest (CSRF defense)
        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $token)
            ->postJson('/api/v1/auth/logout')
            ->assertForbidden();

        $logoutResponse = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $token)
            ->withHeader('X-Requested-With', 'XMLHttpRequest')
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $expiredCookie = collect($logoutResponse->headers->getCookies())
            ->first(fn ($cookie) => $cookie->getName() === $cookieName);

        $this->assertNotNull($expiredCookie);
        $this->assertSame('', $expiredCookie->getValue());
        $this->assertLessThanOrEqual(time(), $expiredCookie->getExpiresTime());

        $this->app['auth']->forgetGuards();

        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $token)
            ->getJson('/api/v1/auth/me')
            ->assertUnauthorized();

        // OAuth exchange also sets the HttpOnly auth cookie
        $oauthCode = app(\App\Services\OAuthLoginCodeService::class)->create($user, 'google', request());
        $oauthResponse = $this->postJson('/api/v1/auth/oauth/exchange', [
            'code' => $oauthCode,
            'device_name' => 'web-client',
        ])->assertOk();

        $oauthCookie = collect($oauthResponse->headers->getCookies())
            ->first(fn ($cookie) => $cookie->getName() === $cookieName);

        $this->assertNotNull($oauthCookie);
        $this->assertSame($oauthResponse->json('token.access_token'), $oauthCookie->getValue());
        $this->assertTrue($oauthCookie->isHttpOnly());
    }

    private function mockGoogleUser(array $attributes = []): void
    {
        $provider = \Mockery::mock();
        $provider->shouldReceive('stateless')->once()->andReturnSelf();
        $provider->shouldReceive('user')->once()->andReturn(SocialiteUser::fake(array_merge([
            'id' => 'google-123', 'name' => 'Google User', 'email' => 'google@example.org',
            'avatar' => 'https://example.org/avatar.jpg', 'email_verified' => true,
        ], $attributes)));
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);
    }

    private function createUserWithPermissions(): User
    {
        $permission = Permission::firstOrCreate(
            ['name' => 'beneficiaries.view', 'guard_name' => 'web'],
            ['group' => 'beneficiaries'],
        );

        $role = Role::firstOrCreate(
            ['name' => 'ngo_staff', 'guard_name' => 'web'],
            ['label' => 'NGO Staff'],
        );

        $role->syncPermissions([$permission]);

        $user = User::create([
            'name' => 'API User',
            'email' => fake()->unique()->safeEmail(),
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_ACTIVE,
            'email_verified_at' => now(),
        ]);

        $user->assignRole($role);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return $user;
    }

    private function loginToken(User $user): string
    {
        return $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'secret-password',
            'device_name' => 'API Client',
        ])->assertOk()
            ->json('token.access_token');
    }
}
