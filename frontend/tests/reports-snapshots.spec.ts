import { expect, test, type Page, type Route } from '@playwright/test';

const staffUser = {
  id: 1,
  uuid: 'reports-user-1',
  name: 'Reports Officer',
  email: 'reports@triumphchi.org',
  preferred_locale: 'en',
  status: 'active',
  must_reset_password: false,
  roles: ['finance_officer'],
  permissions: ['reports.view', 'beneficiaries.view', 'funds.view'],
};

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'school', label: 'School' },
  { key: 'amount_required', label: 'Required' },
];

const templates = [
  {
    key: 'beneficiary-summary',
    name: 'Beneficiary Summary',
    category: 'beneficiaries',
    format: 'PDF',
    formats: ['PDF', 'Excel', 'CSV'],
    filters: ['region_id', 'school_id', 'academic_year', 'support_status', 'funding_status'],
    columns,
    default_sort: { column: 'name', direction: 'asc' },
    last_generated: '2026-12-16T09:30:00Z',
    latest_snapshot: { uuid: 'snap-v2', version: 2, generated_at: '2026-12-16T09:30:00Z' },
  },
  {
    key: 'funding-gap',
    name: 'Funding Gap Report',
    category: 'funding',
    format: 'Excel',
    formats: ['PDF', 'Excel', 'CSV'],
    filters: ['region_id'],
    columns,
    default_sort: { column: 'amount_required', direction: 'desc' },
    last_generated: null,
    latest_snapshot: null,
  },
];

function snapshot(uuid: string, version: number, latestVersion = 2, template = templates[0]) {
  return {
    uuid,
    template_key: template.key,
    title: template.name,
    category: template.category,
    version,
    latest_version: latestVersion,
    is_latest: version === latestVersion,
    parameters_hash: `hash-${template.key}`,
    row_count: 120,
    generated_at: `2026-12-1${version}T09:30:00Z`,
    generated_by: 'Reports Officer',
    formats: ['PDF', 'Excel', 'CSV'],
    filters: [{ key: 'region_id', label: 'Region', value: 'North West' }],
    parameters: {
      filters: { region_id: '3' },
      columns: ['name', 'school', 'amount_required'],
      sort: { column: 'name', direction: 'asc' },
    },
    columns: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'school', label: 'School', type: 'text' },
      { key: 'amount_required', label: 'Required', type: 'amount' },
    ],
    sort: { column: 'name', label: 'Name', direction: 'asc' },
    summary: [
      { label: 'Beneficiaries', value: '120' },
      { label: 'Required', value: '12,500,000' },
      { label: 'Funded', value: '4,200,000' },
    ],
    rows: [
      ['Grace Neba', 'GHS Bamenda', '125,000'],
      ['Paul Tabi', 'GBHS Mankon', `${version}00,000`],
    ],
    rows_shown: 2,
  };
}

interface ApiLog {
  generated: Array<Record<string, unknown>>;
  requestPolls: number;
}

async function mockReportsApi(page: Page): Promise<ApiLog> {
  const log: ApiLog = { generated: [], requestPolls: 0 };

  await page.addInitScript(() => {
    window.localStorage.setItem('triumphchi.authenticated', 'true');
  });

  await page.route('**/api/v1/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, json: { success: true, message: 'OK', data } });

    if (path === '/auth/me') {
      await route.fulfill({ json: { data: staffUser } });
      return;
    }

    if (path === '/reports/dashboard') {
      await json({
        categories: [
          { key: 'beneficiaries', label: 'Beneficiaries', available: 1, description: 'Children.' },
          { key: 'funding', label: 'Funding', available: 1, description: 'Gaps.' },
        ],
        quick_reports: [],
        templates,
        insights: [],
        filter_options: {
          regions: [{ value: '3', label: 'North West' }],
          schools: [],
          academic_years: [],
          support_statuses: [],
          funding_statuses: [],
        },
        queue: [],
        saved_reports: [snapshot('snap-v2', 2), snapshot('snap-v1', 1)],
        scheduled_reports: [],
      });
      return;
    }

    if (path === '/reports/queue') {
      await json([]);
      return;
    }

    if (path === '/reports/generate') {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      log.generated.push(body);
      await json(
        {
          uuid: 'request-1',
          template_key: body.template_key,
          title: 'Funding Gap Report',
          category: 'funding',
          format: body.format,
          status: 'queued',
          status_label: 'Queued',
          progress: 5,
          filters: {},
          fields: [],
          regenerate: Boolean(body.regenerate),
          reused_snapshot: false,
          snapshot_uuid: null,
          snapshot_version: null,
          error: null,
          queued_at: new Date().toISOString(),
        },
        201,
      );
      return;
    }

    if (path === '/reports/requests/request-1') {
      log.requestPolls += 1;
      const done = log.requestPolls > 1;
      await json({
        uuid: 'request-1',
        template_key: 'funding-gap',
        title: 'Funding Gap Report',
        category: 'funding',
        format: 'Excel',
        status: done ? 'completed' : 'processing',
        status_label: done ? 'Ready' : 'Processing',
        progress: done ? 100 : 40,
        filters: {},
        fields: [],
        regenerate: false,
        reused_snapshot: false,
        snapshot_uuid: done ? 'snap-gap-v1' : null,
        snapshot_version: done ? 1 : null,
        error: null,
        queued_at: new Date().toISOString(),
      });
      return;
    }

    if (path === '/reports/snapshots') {
      const hash = url.searchParams.get('parameters_hash');
      const data =
        hash === 'hash-funding-gap'
          ? [snapshot('snap-gap-v1', 1, 1, templates[1])]
          : [snapshot('snap-v2', 2), snapshot('snap-v1', 1)];
      await route.fulfill({
        json: {
          success: true,
          data,
          meta: { current_page: 1, last_page: 1, per_page: 20, total: data.length },
          links: {},
        },
      });
      return;
    }

    const exportMatch = /^\/reports\/snapshots\/([\w-]+)\/export$/.exec(path);
    if (exportMatch) {
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=UTF-8',
          'Content-Disposition': `attachment; filename=beneficiary-summary-v2-2026-12-16.csv`,
          'Access-Control-Expose-Headers': 'Content-Disposition',
        },
        body: 'Name,School\nGrace Neba,GHS Bamenda\n',
      });
      return;
    }

    const snapshotMatch = /^\/reports\/snapshots\/([\w-]+)$/.exec(path);
    if (snapshotMatch) {
      const uuid = snapshotMatch[1];
      await json(
        uuid === 'snap-gap-v1'
          ? snapshot('snap-gap-v1', 1, 1, templates[1])
          : snapshot(uuid, uuid === 'snap-v1' ? 1 : 2),
      );
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'Not found' } });
  });

  return log;
}

test.describe('report snapshots', () => {
  test.skip(({ isMobile }) => isMobile, 'Viewport sizes are set per test');

  test('a saved report opens its latest version with history and downloads', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await mockReportsApi(page);
    await page.goto('/en/staff/reports');

    const library = page.locator('table').filter({ hasText: 'Beneficiary Summary' });
    await library.getByRole('button', { name: 'View: Beneficiary Summary' }).click();

    const dialog = page.getByRole('dialog', { name: 'Beneficiary Summary' });
    await expect(dialog.getByText('Latest version', { exact: true })).toBeVisible();
    await expect(dialog.getByText('12,500,000')).toBeVisible();
    await expect(dialog.getByRole('cell', { name: 'Grace Neba' })).toBeVisible();
    await expect(dialog.getByText('Showing 2 of 120 rows', { exact: false })).toBeVisible();

    // History lists both versions; an earlier one opens as such.
    await expect(dialog.getByText('Version history')).toBeVisible();
    await dialog.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(dialog.getByText('Earlier version', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Version 2 is newer.')).toBeVisible();

    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download CSV' }).click();
    expect((await download).suggestedFilename()).toBe('beneficiary-summary-v2-2026-12-16.csv');
  });

  test('a report without a saved version is generated and followed until ready', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    const log = await mockReportsApi(page);
    await page.goto('/en/staff/reports');

    const library = page.locator('table').filter({ hasText: 'Funding Gap Report' });
    await library
      .getByRole('row', { name: /Funding Gap Report/ })
      .getByRole('button', { name: 'Generate' })
      .click();

    const dialog = page.getByRole('dialog', { name: 'Funding Gap Report' });
    await expect(dialog.getByText('Preparing the report…')).toBeVisible();
    await expect(dialog.getByText('Latest version')).toBeVisible({ timeout: 10_000 });
    expect(log.generated[0]).toMatchObject({ template_key: 'funding-gap', regenerate: false });

    await dialog.getByRole('button', { name: 'Regenerate' }).click();
    await expect.poll(() => log.generated.length).toBe(2);
    expect(log.generated[1]).toMatchObject({
      template_key: 'funding-gap',
      regenerate: true,
      filters: { region_id: '3' },
      fields: ['name', 'school', 'amount_required'],
      sort: 'asc',
    });
  });

  test('the builder sends column keys and only the filters the report uses', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    const log = await mockReportsApi(page);
    await page.goto('/en/staff/reports');

    await page.getByRole('combobox', { name: 'Report', exact: true }).selectOption('funding-gap');
    // The funding gap report is filtered by region only.
    await expect(page.getByRole('combobox', { name: 'School', exact: true })).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Region', exact: true }).selectOption('3');
    await page.getByRole('checkbox', { name: 'School' }).uncheck();
    await page.getByRole('button', { name: 'Build Report' }).click();

    await expect.poll(() => log.generated.length).toBe(1);
    expect(log.generated[0]).toMatchObject({
      template_key: 'funding-gap',
      filters: { region_id: '3' },
      fields: ['name', 'amount_required'],
      sort: 'desc',
    });
  });

  for (const width of [320, 360, 390]) {
    test(`the reports page and viewer fit a ${width}px screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await mockReportsApi(page);
      // As in the staff layout spec: a font as wide as the Linux runner's fallback.
      await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = '* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }';
          document.head.append(style);
        });
      });
      await page.goto('/fr/staff/reports');
      await expect(page.getByText('Beneficiary Summary').first()).toBeVisible();

      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth, 'reports page must not scroll sideways').toBeLessThanOrEqual(width);

      await page.getByRole('button', { name: 'Voir: Beneficiary Summary' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByText('Dernière version')).toBeVisible();

      if (process.env.REPORT_SCREENSHOTS) {
        await page.screenshot({
          path: `${process.env.REPORT_SCREENSHOTS}/viewer-${width}.png`,
          fullPage: false,
        });
      }

      // Nothing inside the viewer may reach past its panel (the panel clips its content).
      const escaped = await dialog
        .locator('section')
        .first()
        .evaluate((panel) => {
          const edge = panel.getBoundingClientRect().right;
          return Array.from(panel.querySelectorAll('*'))
            .filter((element) => !element.closest('.overflow-auto'))
            .filter((element) => element.getBoundingClientRect().right > edge + 0.5)
            .map((element) => (element.textContent ?? element.tagName).trim().slice(0, 40));
        });
      expect(escaped, 'viewer content outside its panel').toEqual([]);

      const dialogWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(dialogWidth, 'viewer must not scroll the page sideways').toBeLessThanOrEqual(width);
    });
  }
});
