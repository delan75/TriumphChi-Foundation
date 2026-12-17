import { expect, test, type Page } from '@playwright/test';

const superAdmin = {
  id: 1,
  uuid: 'admin-uuid-1',
  name: 'Super Admin',
  email: 'admin@triumphchi.org',
  preferred_locale: 'en',
  status: 'active',
  must_reset_password: false,
  roles: ['super_administrator'],
  permissions: [
    'applications.view',
    'beneficiaries.view',
    'blog_posts.view',
    'contact_messages.view',
    'donations.view',
    'funds.view',
    'impact_updates.view',
    'reports.view',
    'users.view',
  ],
};

async function mockStaffApi(page: Page, user: typeof superAdmin) {
  await page.addInitScript(() => {
    window.localStorage.setItem('triumphchi.authenticated', 'true');
  });

  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path.endsWith('/auth/me')) {
      // The API's own shape for this endpoint: the resource under data, with no success flag.
      await route.fulfill({ json: { data: user } });
      return;
    }

    if (path.endsWith('/dashboard/summary')) {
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
}

// The desktop sidebar stays in the DOM on small screens, hidden, so it can be checked in every project.
function sidebarLink(page: Page, label: string) {
  return page
    .locator('aside nav[aria-label="Staff navigation"]')
    .getByRole('link', { name: label, exact: true, includeHidden: true });
}

test('staff pages stay available after the profile page reloads the current user', async ({
  page,
}) => {
  await mockStaffApi(page, superAdmin);

  await page.goto('/en/staff/profile');
  await expect(page.getByRole('heading', { name: 'Super Admin' })).toBeVisible();

  for (const label of ['Applications', 'Beneficiaries', 'Funding', 'Reports', 'Users']) {
    await expect(sidebarLink(page, label)).toHaveCount(1);
  }

  await page.goto('/en/staff/beneficiaries');
  await expect(page.getByText('Beneficiary access required')).toHaveCount(0);
  await expect(sidebarLink(page, 'Users')).toHaveCount(1);
});

test('sidebar links only the pages whose API the user can read', async ({ page }) => {
  await mockStaffApi(page, {
    ...superAdmin,
    name: 'Field Officer',
    roles: ['field_officer'],
    permissions: ['applications.view', 'funds.view', 'impact_updates.view'],
  });

  await page.goto('/en/staff/profile');
  await expect(page.getByRole('heading', { name: 'Field Officer' })).toBeVisible();

  await expect(sidebarLink(page, 'Applications')).toHaveCount(1);
  // Funding lists donations (donations.view) and Reports reads reports.view endpoints.
  await expect(sidebarLink(page, 'Funding')).toHaveCount(0);
  await expect(sidebarLink(page, 'Reports')).toHaveCount(0);
  await expect(sidebarLink(page, 'Users')).toHaveCount(0);
});
