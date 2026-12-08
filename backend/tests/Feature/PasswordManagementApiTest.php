<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class PasswordManagementApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolePermissionSeeder::class);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function test_forgot_password_succeeds_and_generates_localized_frontend_reset_url(): void
    {
        Notification::fake();
        config(['app.frontend_url' => 'https://triumphchi.org/']);

        $user = $this->createActiveUser([
            'email' => 'french.staff@example.org',
            'preferred_locale' => 'fr',
        ]);

        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => $user->email,
        ])->assertOk();

        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use ($user): bool {
            $mail = $notification->toMail($user);
            $url = $mail->actionUrl;
            $parts = parse_url($url);
            parse_str($parts['query'] ?? '', $query);

            $this->assertSame('https', $parts['scheme'] ?? null);
            $this->assertSame('triumphchi.org', $parts['host'] ?? null);
            $this->assertSame('/fr/reset-password', $parts['path'] ?? null);
            $this->assertNotEmpty($query['token'] ?? null);
            $this->assertSame($user->email, $query['email'] ?? null);

            return true;
        });

        $this->travel(65)->seconds();

        $this->withHeaders(['X-Locale' => 'en'])
            ->postJson('/api/v1/auth/forgot-password', [
                'email' => $user->email,
            ])->assertOk();

        Notification::assertSentToTimes($user, ResetPassword::class, 2);

        $sentNotifications = Notification::sent($user, ResetPassword::class);
        $secondUrl = $sentNotifications->last()->toMail($user)->actionUrl;
        $this->assertStringStartsWith('https://triumphchi.org/en/reset-password?', $secondUrl);
    }

    public function test_named_password_reset_fallback_route_resolves_and_redirects_to_frontend(): void
    {
        config(['app.frontend_url' => 'https://triumphchi.org']);

        $url = route('password.reset', [
            'token' => 'fallback-token-123',
            'email' => 'staff@example.org',
        ]);

        $this->assertStringContainsString('/reset-password/fallback-token-123', $url);

        $this->get($url)
            ->assertRedirect('https://triumphchi.org/en/reset-password?token=fallback-token-123&email=staff%40example.org');
    }

    public function test_reset_password_via_token_updates_password_and_clears_forced_reset(): void
    {
        $user = $this->createActiveUser([
            'password' => 'OldPassword123!',
            'must_reset_password' => true,
        ]);

        $token = Password::broker()->createToken($user);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'RecoveredSecret123!',
            'password_confirmation' => 'RecoveredSecret123!',
        ])->assertOk();

        $fresh = $user->fresh();
        $this->assertTrue(Hash::check('RecoveredSecret123!', (string) $fresh->password));
        $this->assertFalse($fresh->must_reset_password);
        $this->assertNotNull($fresh->password_changed_at);
    }

    public function test_authenticated_user_can_change_own_password_and_revokes_other_sessions(): void
    {
        $user = $this->createActiveUser([
            'password' => 'InitialSecret123!',
        ]);

        $currentToken = $user->createToken('Current Browser');
        $otherToken = $user->createToken('Old Mobile Session');

        $response = $this->withToken($currentToken->plainTextToken)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'InitialSecret123!',
                'password' => 'UpdatedSecret456!',
                'password_confirmation' => 'UpdatedSecret456!',
            ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('message', 'Your password has been updated successfully.')
            ->assertJsonPath('user.must_reset_password', false);

        $fresh = $user->fresh();
        $this->assertTrue(Hash::check('UpdatedSecret456!', (string) $fresh->password));
        $this->assertFalse(Hash::check('InitialSecret123!', (string) $fresh->password));
        $this->assertNotNull($fresh->password_changed_at);

        // Current session token preserved, other sessions revoked
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $currentToken->accessToken->id]);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $otherToken->accessToken->id]);

        // Audit log must never contain plaintext passwords
        $audit = AuditLog::query()
            ->where('user_id', $user->id)
            ->where('action', 'password_changed')
            ->latest('id')
            ->first();

        $this->assertNotNull($audit);
        $serializedMetadata = json_encode($audit->after_values);
        $this->assertStringNotContainsString('InitialSecret123!', (string) $serializedMetadata);
        $this->assertStringNotContainsString('UpdatedSecret456!', (string) $serializedMetadata);
    }

    public function test_change_password_validation_and_authentication_guards(): void
    {
        $this->putJson('/api/v1/auth/password', [
            'current_password' => 'InitialSecret123!',
            'password' => 'UpdatedSecret456!',
            'password_confirmation' => 'UpdatedSecret456!',
        ])->assertUnauthorized();

        $user = $this->createActiveUser(['password' => 'InitialSecret123!']);
        Sanctum::actingAs($user);

        // Wrong current password
        $this->putJson('/api/v1/auth/password', [
            'current_password' => 'WrongPassword123!',
            'password' => 'UpdatedSecret456!',
            'password_confirmation' => 'UpdatedSecret456!',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('current_password');

        // Same password rejected
        $this->putJson('/api/v1/auth/password', [
            'current_password' => 'InitialSecret123!',
            'password' => 'InitialSecret123!',
            'password_confirmation' => 'InitialSecret123!',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('password');
    }

    public function test_change_password_ignores_foreign_user_identifiers_to_prevent_idor(): void
    {
        $attacker = $this->createActiveUser(['password' => 'AttackerPass123!']);
        $victim = $this->createActiveUser(['password' => 'VictimOriginalPass123!']);
        $victimOriginalHash = $victim->password;

        Sanctum::actingAs($attacker);

        $this->putJson('/api/v1/auth/password', [
            'user_id' => $victim->id,
            'uuid' => $victim->uuid,
            'current_password' => 'AttackerPass123!',
            'password' => 'AttackerNewPass456!',
            'password_confirmation' => 'AttackerNewPass456!',
        ])->assertOk();

        $this->assertTrue(Hash::check('AttackerNewPass456!', (string) $attacker->fresh()->password));
        $this->assertSame($victimOriginalHash, $victim->fresh()->password);
    }

    public function test_admin_can_force_password_reset_and_blocks_protected_apis_until_changed(): void
    {
        $admin = $this->createActiveUser([], ['users.view', 'users.create', 'users.update']);
        $adminToken = $admin->createToken('Admin Session')->plainTextToken;

        // Admin creates user with forced reset enabled
        $createResponse = $this->withToken($adminToken)->postJson('/api/v1/users', [
            'name' => 'Forced Reset Staff',
            'email' => 'forced.staff@example.org',
            'roles' => ['ngo_staff'],
            'must_reset_password' => true,
        ])->assertCreated()
            ->assertJsonPath('data.must_reset_password', true);

        $targetUuid = $createResponse->json('data.uuid');

        // Admin can also toggle must_reset_password during user edit
        $this->withToken($adminToken)->patchJson("/api/v1/users/{$targetUuid}", [
            'must_reset_password' => false,
        ])->assertOk()
            ->assertJsonPath('data.must_reset_password', false);

        $this->withToken($adminToken)->patchJson("/api/v1/users/{$targetUuid}", [
            'must_reset_password' => true,
        ])->assertOk()
            ->assertJsonPath('data.must_reset_password', true);

        // Simulate verified active user with known password and forced reset
        $targetUser = User::where('uuid', $targetUuid)->firstOrFail();
        $targetUser->forceFill([
            'status' => User::STATUS_ACTIVE,
            'email_verified_at' => now(),
            'password' => Hash::make('TempAdminPass123!'),
            'must_reset_password' => true,
        ])->save();

        $this->app['auth']->forgetGuards();

        // Login succeeds and exposes must_reset_password = true
        $loginResponse = $this->withoutToken()
            ->postJson('/api/v1/auth/login', [
                'email' => $targetUser->email,
                'password' => 'TempAdminPass123!',
                'device_name' => 'Staff Browser',
            ])->assertOk()
            ->assertJsonPath('user.must_reset_password', true);

        $token = $loginResponse->json('token.access_token');
        $this->app['auth']->forgetGuards();

        // Allowed endpoints while must_reset_password = true
        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.must_reset_password', true);

        // Blocked workspace endpoints while must_reset_password = true
        $this->withToken($token)
            ->getJson('/api/v1/dashboard/summary')
            ->assertForbidden()
            ->assertJsonPath('code', 'PASSWORD_RESET_REQUIRED');

        // Complete password change
        $this->withToken($token)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'TempAdminPass123!',
                'password' => 'PermanentStaffPass789!',
                'password_confirmation' => 'PermanentStaffPass789!',
            ])->assertOk()
            ->assertJsonPath('user.must_reset_password', false);

        // Protected APIs are immediately accessible again with the same session token
        $this->withToken($token)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk();

        // Logout works even when flagged
        $targetUser->forceFill(['must_reset_password' => true])->save();
        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();
    }

    public function test_must_reset_password_cannot_be_mass_assigned_or_self_cleared_without_password_change(): void
    {
        $user = $this->createActiveUser([
            'password' => 'InitialPass123!',
            'must_reset_password' => true,
        ]);

        // Mass-assignment fill ignores must_reset_password
        $user->fill(['must_reset_password' => false])->save();
        $this->assertTrue($user->fresh()->must_reset_password);

        // Regular non-admin user cannot update via /api/v1/users/{uuid}
        $token = $user->createToken('Staff Token')->plainTextToken;

        $this->withToken($token)
            ->patchJson("/api/v1/users/{$user->uuid}", [
                'must_reset_password' => false,
            ])->assertForbidden()
            ->assertJsonPath('code', 'PASSWORD_RESET_REQUIRED');
    }

    private function createActiveUser(array $attributes = [], array $permissions = []): User
    {
        $password = $attributes['password'] ?? 'Password123!';
        $mustReset = (bool) ($attributes['must_reset_password'] ?? false);
        unset($attributes['must_reset_password'], $attributes['password']);

        $user = User::create(array_merge([
            'name' => 'Test Staff User',
            'email' => fake()->unique()->safeEmail(),
            'password' => $password,
            'preferred_locale' => 'en',
            'status' => User::STATUS_ACTIVE,
            'email_verified_at' => now(),
        ], $attributes));

        if ($mustReset) {
            $user->forceFill(['must_reset_password' => true])->save();
        }

        if ($permissions !== []) {
            foreach ($permissions as $permission) {
                Permission::firstOrCreate(
                    ['name' => $permission, 'guard_name' => 'web'],
                    ['group' => str($permission)->before('.')->toString()],
                );
            }

            $role = Role::firstOrCreate(['name' => 'pw_test_role_'.$user->id, 'guard_name' => 'web']);
            $role->syncPermissions($permissions);
            $user->assignRole($role);
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }

        return $user;
    }
}
