import { expect, test, type Page } from '@playwright/test';

// Viewport sizes are set per test, so the desktop project is enough.
test.skip(({ isMobile }) => isMobile, 'Viewport sizes are set per test');

const staffUser = {
  id: 1,
  uuid: 'admin-uuid-1',
  name: 'Staging Administrator',
  email: 'admin@triumphchi.org',
  preferred_locale: 'en',
  status: 'active',
  must_reset_password: false,
  roles: ['super_administrator'],
  permissions: ['applications.view', 'beneficiaries.view', 'donations.view', 'reports.view'],
};

// Large counts make the narrowest cards prove that values stay inside them.
const metrics = [
  'applications_pending_review',
  'beneficiaries_supported',
  'schools_connected',
  'active_sponsorships',
  'funding_awaiting_allocation',
].map((key, index) => ({
  key,
  count: 1_234_567 * (index + 1),
  path: '/staff',
  tone: 'info',
}));

async function mockStaffApi(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('triumphchi.authenticated', 'true');
  });

  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path.endsWith('/auth/me')) {
      await route.fulfill({ json: { data: staffUser } });
      return;
    }

    if (path.endsWith('/dashboard/summary')) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            metrics,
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

    if (path.endsWith('/beneficiaries')) {
      await route.fulfill({
        json: {
          data: [],
          meta: { current_page: 1, last_page: 1, per_page: 12, total: 0 },
          links: {},
          summary: {
            total_count: 1_234_567,
            status_counts: {},
            active_support_count: 987_654,
            awaiting_sponsorship_count: 45_678,
            graduated_count: 3_210,
            funding_gap_count: 12_345,
            sponsored_count: 54_321,
            school_changes_count: 678,
          },
          filters: {},
        },
      });
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'Not found' } });
  });
}

// Linux runners fall back to DejaVu Sans, which is much wider than the fonts on a developer's
// machine. A font as wide on every machine makes a local run measure what CI measures.
async function useWideFont(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
      document.head.append(style);
    });
  });
}

async function layoutReport(page: Page) {
  return page.evaluate(() => {
    const rect = (element: Element | null) => element?.getBoundingClientRect() ?? null;
    const grids = Array.from(document.querySelectorAll('[data-kpi-grid]'));

    return {
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      grids: grids.map((grid) => {
        const cards = Array.from(grid.children);
        const firstRowTop = Math.min(...cards.map((card) => card.getBoundingClientRect().top));
        const firstRow = cards.filter(
          (card) => Math.abs(card.getBoundingClientRect().top - firstRowTop) < 1,
        );
        const escaped = cards.flatMap((card) => {
          const box = card.getBoundingClientRect();
          return Array.from(card.querySelectorAll('*'))
            .filter((child) => {
              const inner = child.getBoundingClientRect();
              return (
                inner.width > 0 && (inner.left < box.left - 0.5 || inner.right > box.right + 0.5)
              );
            })
            .map((child) => (child.textContent ?? child.tagName).trim().slice(0, 40));
        });

        return { cards: cards.length, columns: firstRow.length, escaped };
      }),
      header: ['Open navigation', 'search', 'notifications', 'account'].map((name) => {
        const header = document.querySelector('header');
        const match =
          name === 'Open navigation'
            ? header?.querySelector('button[aria-label="Open navigation"]')
            : name === 'search'
              ? header?.querySelector('button[aria-haspopup="dialog"]')
              : name === 'notifications'
                ? header?.querySelector('button[aria-label="Notifications"]')
                : header?.querySelector('button[aria-haspopup="menu"]');
        const box = rect(match ?? null);
        return box ? { name, left: box.left, right: box.right, height: box.height } : { name };
      }),
      headerHeight: rect(document.querySelector('header'))?.height ?? 0,
    };
  });
}

for (const width of [320, 360, 390, 430]) {
  test(`staff header and KPI cards fit a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await mockStaffApi(page);
    await useWideFont(page);

    for (const path of ['/en/staff', '/en/staff/beneficiaries', '/fr/staff/beneficiaries']) {
      await page.goto(path);
      await expect(page.locator('[data-kpi-grid]').first()).toContainText(/1.234.567/);

      const report = await layoutReport(page);

      expect(report.scrollWidth, `${path} must not scroll sideways`).toBeLessThanOrEqual(width);
      expect(report.headerHeight, `${path} header stays on one row`).toBeLessThanOrEqual(72);

      const controls = report.header;
      for (const control of controls) {
        expect(control, `${path} header control ${control.name}`).toHaveProperty('left');
      }
      for (let index = 1; index < controls.length; index += 1) {
        const previous = controls[index - 1] as { right: number; name: string };
        const current = controls[index] as { left: number; name: string };
        expect(
          current.left,
          `${path}: ${current.name} must not overlap ${previous.name}`,
        ).toBeGreaterThanOrEqual(previous.right);
      }
      expect((controls.at(-1) as { right: number }).right).toBeLessThanOrEqual(width);

      for (const grid of report.grids) {
        expect(grid.columns, `${path} KPI cards per row`).toBe(width < 360 ? 1 : 2);
        expect(grid.escaped, `${path} KPI content outside its card`).toEqual([]);
      }

      // The locale selector leaves the header and floats at the bottom right.
      await expect(
        page.locator('header').getByRole('button', { name: /Choose language|Choisir la langue/ }),
      ).toBeHidden();
      const floating = page.getByRole('button', { name: /Choose language|Choisir la langue/ });
      await expect(floating).toBeVisible();
      const box = await floating.boundingBox();
      expect(box && box.x + box.width).toBeLessThanOrEqual(width);
      expect(box && box.y + box.height).toBeLessThanOrEqual(860);
    }
  });
}

test('desktop keeps the locale selector in the header and wider KPI rows', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await mockStaffApi(page);

  await page.goto('/en/staff/beneficiaries');
  await expect(page.locator('[data-kpi-grid] > *').first()).toBeVisible();

  await expect(
    page.locator('header').getByRole('button', { name: /Choose language/ }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Choose language/ })).toHaveCount(1);

  const report = await layoutReport(page);
  expect(report.grids[0]?.columns).toBe(6);
  expect(report.grids[0]?.escaped).toEqual([]);
});
