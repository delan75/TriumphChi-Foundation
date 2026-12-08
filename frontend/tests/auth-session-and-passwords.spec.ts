import { expect, test } from '@playwright/test';

const fakeUser = {
  id: 42,
  uuid: 'user-uuid-42',
  name: 'Claire Reviewer',
  email: 'claire@triumphchi.org',
  preferred_locale: 'en',
  status: 'active',
  must_reset_password: false,
  roles: ['ngo_staff'],
  permissions: ['applications.view'],
};

test('401 on protected route clears session, suppresses profile error, and redirects with 5s countdown', async ({
  page,
}) => {
  await page.addInitScript((user) => {
    window.localStorage.setItem('triumphchi.authenticated', 'true');
    window.localStorage.setItem('auth_token', 'expired-token');
    window.localStorage.setItem('auth_token_expires_at', '2099-01-01T00:00:00Z');
    window.localStorage.setItem('triumphchi.user', JSON.stringify(user));
  }, fakeUser);

  await page.route('**/api/v1/**', async (route) => {
    await route.fulfill({
      status: 401,
      json: { message: 'Unauthenticated.' },
    });
  });

  await page.goto('/en/staff/profile?section=security');

  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Your session has expired');
  await expect(dialog).toContainText(/Redirecting to login in/);

  // Must not flash misleading profile load error
  await expect(page.getByText('Profile could not be loaded')).not.toBeVisible();

  // Auth storage must be cleared immediately
  const tokenAfter401 = await page.evaluate(() => window.localStorage.getItem('auth_token'));
  expect(tokenAfter401).toBeNull();

  // Clicking Proceed to login redirects immediately with encoded redirectTo
  await page.getByRole('button', { name: 'Proceed to login now' }).click();
  await expect(page).toHaveURL(/\/en\/login\?redirectTo=/);
  expect(new URL(page.url()).searchParams.get('redirectTo')).toBe(
    '/en/staff/profile?section=security',
  );
});

test('401 session expired notice automatically redirects after 5 seconds', async ({ page }) => {
  await page.addInitScript((user) => {
    window.localStorage.setItem('triumphchi.authenticated', 'true');
    window.localStorage.setItem('auth_token', 'expired-token');
    window.localStorage.setItem('auth_token_expires_at', '2099-01-01T00:00:00Z');
    window.localStorage.setItem('triumphchi.user', JSON.stringify(user));
  }, fakeUser);

  await page.route('**/api/v1/**', async (route) => {
    await route.fulfill({
      status: 401,
      json: { message: 'Unauthenticated.' },
    });
  });

  await page.goto('/fr/staff/profile?tab=overview');
  await expect(page.getByRole('alertdialog')).toContainText('Votre session a expiré');

  // Auto-redirects after 5s countdown completes
  await expect(page).toHaveURL(/\/fr\/login\?redirectTo=/, { timeout: 8000 });
  expect(new URL(page.url()).searchParams.get('redirectTo')).toBe('/fr/staff/profile?tab=overview');
});

test('expected 401 on login page does not show session expired countdown', async ({ page }) => {
  await page.route('**/api/v1/auth/login', async (route) => {
    await route.fulfill({
      status: 401,
      json: { message: 'Invalid credentials.' },
    });
  });

  await page.goto('/en/login');
  await page.locator('input[name="email"]').fill('claire@triumphchi.org');
  await page.locator('input[name="password"]').fill('wrong-password');
  await page.locator('button[type="submit"]').click();

  await expect(page.getByText('Invalid credentials.')).toBeVisible();
  await expect(page.getByRole('alertdialog')).not.toBeVisible();
});

test('forced password reset locks workspace until user sets a new password', async ({ page }) => {
  let mustReset = true;

  await page.addInitScript(
    (user) => {
      window.localStorage.setItem('triumphchi.authenticated', 'true');
      window.localStorage.setItem('auth_token', 'valid-token');
      window.localStorage.setItem('auth_token_expires_at', '2099-01-01T00:00:00Z');
      window.localStorage.setItem('triumphchi.user', JSON.stringify(user));
    },
    { ...fakeUser, must_reset_password: true },
  );

  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();

    if (url.endsWith('/auth/password') && route.request().method() === 'PUT') {
      const payload = route.request().postDataJSON() as Record<string, string>;
      expect(payload).toEqual({
        current_password: 'TempPassword123!',
        password: 'NewSecurePassword456!',
        password_confirmation: 'NewSecurePassword456!',
      });
      mustReset = false;
      await route.fulfill({
        json: {
          success: true,
          message: 'Your password has been updated successfully.',
          user: { ...fakeUser, must_reset_password: false },
        },
      });
      return;
    }

    if (url.endsWith('/auth/me')) {
      await route.fulfill({
        json: {
          success: true,
          data: { ...fakeUser, must_reset_password: mustReset },
        },
      });
      return;
    }

    if (url.endsWith('/dashboard/summary')) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            metrics: [],
            recent_activity: [],
            priority_queues: [],
            quick_actions: [],
            charts: { monthly_activity: [] },
            snapshot: { generated_at: new Date().toISOString(), accessible_modules: [] },
          },
        },
      });
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'Not found' } });
  });

  await page.goto('/en/staff/profile');

  await expect(page.getByRole('heading', { name: 'Password update required' })).toBeVisible();
  await expect(page.getByText('An administrator requires you to set a new password')).toBeVisible();

  await page.locator('#forced-current-password').fill('TempPassword123!');
  await page.locator('#forced-new-password').fill('NewSecurePassword456!');
  await page.locator('#forced-confirm-password').fill('NewSecurePassword456!');
  await page.getByRole('button', { name: 'Set New Password & Continue' }).click();

  // Workspace unlocks and renders profile
  await expect(page.getByRole('heading', { name: 'Claire Reviewer' })).toBeVisible();

  // Open Security tab / Change Password self-service form
  await page.getByRole('button', { name: 'Change Password' }).click();
  await expect(page.locator('#self-service-current-password')).toBeVisible();
});
