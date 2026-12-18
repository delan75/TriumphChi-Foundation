import { expect, test, type Page, type Route } from '@playwright/test';

const BODY = [
  'Exercise books reached the school this week, with **pens for every pupil**.',
  '{{media:photo-1}}',
  '## What arrived',
  '- Exercise books\n- Pens and rulers',
  'Read [how we choose schools](/en/about) or [the ministry notice](https://example.org/notice).',
  '<script>window.__blogXss = true</script>',
  '{{media:video-1}}',
].join('\n\n');

const media = [
  {
    key: 'photo-1',
    type: 'image',
    url: '/logo.png',
    title: { en: 'Class photo' },
    alt: { en: 'Pupils holding new books' },
    caption: { en: 'New books in class.' },
    credit: 'Field team',
    layout: 'full',
    position: 0,
  },
  {
    key: 'video-1',
    type: 'video',
    url: '/missing-video.mp4',
    title: { en: 'Delivery day' },
    alt: { en: 'Delivery day video' },
    caption: { en: null },
    credit: null,
    layout: 'inset',
    position: 1,
  },
];

function blogPost(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    uuid: 'post-live',
    reference: 'BLOG-2026-0007',
    title: { en: 'Books reach Bamenda', fr: 'Des livres arrivent à Bamenda' },
    current_title: 'Books reach Bamenda',
    slug: { en: 'books-reach-bamenda', fr: 'des-livres-arrivent-a-bamenda' },
    current_slug: 'books-reach-bamenda',
    excerpt: { en: 'A delivery of books for 120 pupils.' },
    current_excerpt: 'A delivery of books for 120 pupils.',
    body: { en: BODY, fr: null },
    current_body: BODY,
    status: 'published',
    status_label: 'Published',
    is_live: true,
    is_scheduled: false,
    link_has_been_public: true,
    is_featured: false,
    featured_image_path: null,
    featured_image_alt: { en: 'Books' },
    current_featured_image_alt: 'Books',
    seo_title: null,
    current_seo_title: 'Books reach Bamenda',
    seo_description: null,
    current_seo_description: 'A delivery of books for 120 pupils.',
    media,
    current_media: media.map((item) => ({
      ...item,
      title: item.title.en,
      alt: item.alt.en,
      caption: item.caption.en,
    })),
    reading_minutes: 2,
    published_at: '2026-12-10T09:00:00Z',
    archived_at: null,
    category: null,
    tags: [],
    author: { id: 1, name: 'Field Writer' },
    publisher: { id: 1, name: 'Field Writer' },
    earlier_links: [],
    created_at: '2026-12-09T09:00:00Z',
    updated_at: '2026-12-10T09:00:00Z',
    ...overrides,
  };
}

function listPage(page: number, total: number, perPage: number) {
  const start = (page - 1) * perPage;
  const count = Math.max(0, Math.min(perPage, total - start));
  const data = Array.from({ length: count }, (_, index) => {
    const number = start + index + 1;
    return blogPost({
      uuid: `post-${number}`,
      current_title: `Field note ${number}`,
      current_slug: `field-note-${number}`,
      current_body: undefined,
      body: undefined,
    });
  });

  return {
    success: true,
    message: 'OK',
    data,
    meta: {
      current_page: page,
      last_page: Math.ceil(total / perPage),
      per_page: perPage,
      total,
    },
    links: {},
  };
}

const staffUser = (permissions: string[]) => ({
  id: 1,
  uuid: 'blog-editor-1',
  name: 'Blog Editor',
  email: 'editor@triumphchi.org',
  preferred_locale: 'en',
  status: 'active',
  must_reset_password: false,
  roles: ['ngo_staff'],
  permissions,
});

interface StaffLog {
  updates: Array<Record<string, unknown>>;
  deletes: string[];
  listQueries: URLSearchParams[];
}

async function mockStaffBlog(page: Page, permissions: string[]): Promise<StaffLog> {
  const log: StaffLog = { updates: [], deletes: [], listQueries: [] };

  await page.addInitScript(() => {
    window.localStorage.setItem('triumphchi.authenticated', 'true');
  });

  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, json: { success: true, message: 'OK', data } });

    if (path === '/auth/me') {
      await route.fulfill({ json: { data: staffUser(permissions) } });
      return;
    }

    if (path === '/blog/options') {
      await json({
        categories: [],
        tags: [],
        statuses: ['draft', 'review', 'published', 'archived'].map((value) => ({
          value,
          label: value,
        })),
      });
      return;
    }

    if (path === '/blog-posts' && request.method() === 'GET') {
      log.listQueries.push(url.searchParams);
      await route.fulfill({
        json: {
          ...listPage(1, 1, 12),
          data: [blogPost()],
          summary: {
            total_count: 1,
            status_counts: { published: 1 },
            draft_count: 0,
            review_count: 0,
            published_count: 1,
            scheduled_count: 0,
            archived_count: 0,
          },
        },
      });
      return;
    }

    if (path === '/blog-posts/post-live') {
      if (request.method() === 'PUT') {
        const body = request.postDataJSON() as Record<string, unknown>;
        log.updates.push(body);
        await json(blogPost({ slug: body.slug, current_slug: (body.slug as { en: string }).en }));
        return;
      }

      if (request.method() === 'DELETE') {
        log.deletes.push('post-live');
        await json(null);
        return;
      }

      await json(blogPost());
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'Not found' } });
  });

  return log;
}

test.describe('public blog', () => {
  test('an article renders its Markdown, places media where written and keeps photos untouched', async ({
    page,
  }) => {
    await page.route('**/api/v1/public/blog-posts/books-reach-bamenda', (route) =>
      route.fulfill({ json: { success: true, data: blogPost() } }),
    );

    await page.goto('/en/blog/books-reach-bamenda');

    const content = page.locator('[data-article-content]');
    await expect(content.getByRole('heading', { level: 2, name: 'What arrived' })).toBeVisible();
    await expect(content.getByRole('listitem').filter({ hasText: 'Exercise books' })).toBeVisible();
    await expect(content.locator('strong')).toHaveText('pens for every pupil');

    const internal = content.getByRole('link', { name: 'how we choose schools' });
    await expect(internal).toHaveAttribute('href', '/en/about');
    await expect(internal).not.toHaveAttribute('target', '_blank');
    const external = content.getByRole('link', { name: 'the ministry notice' });
    await expect(external).toHaveAttribute('target', '_blank');
    await expect(external).toHaveAttribute('rel', 'noopener noreferrer');

    // Raw HTML is shown as text, never run.
    await expect(content).toContainText('<script>window.__blogXss = true</script>');
    expect(
      await page.evaluate(() => (window as { __blogXss?: boolean }).__blogXss),
    ).toBeUndefined();

    // The photo sits after the first paragraph, before the heading; the video at the end.
    const order = await content.evaluate((element) =>
      Array.from(element.children).map((child) => child.tagName.toLowerCase()),
    );
    expect(order).toEqual(['p', 'figure', 'h2', 'ul', 'p', 'p', 'figure']);

    const photo = content.getByRole('img', { name: 'Pupils holding new books' });
    await expect(photo).toBeVisible();
    const photoStyle = await photo.evaluate((element) => {
      const style = getComputedStyle(element);
      return { opacity: style.opacity, filter: style.filter, fit: style.objectFit };
    });
    expect(photoStyle).toEqual({ opacity: '1', filter: 'none', fit: 'fill' });
    await expect(content.locator('figure').first()).toContainText('New books in class. Field team');
    // Nothing is laid over the media: a figure holds only the file and its caption.
    await expect(content.locator('figure > :not(img):not(video):not(figcaption)')).toHaveCount(0);

    const videoFit = await content
      .locator('video')
      .evaluate((element) => getComputedStyle(element).objectFit);
    expect(videoFit).not.toBe('cover');
    await expect(content.locator('video')).toHaveAttribute('aria-label', 'Delivery day video');

    // The article never scrolls sideways, on phones included.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await expect(page.getByText('Reading time')).toBeVisible();
    await expect(page.getByText('December 10, 2026').first()).toBeVisible();
  });

  test('an earlier link opens the article at its current address', async ({ page }) => {
    await page.route('**/api/v1/public/blog-posts/*', (route) =>
      route.fulfill({ json: { success: true, data: blogPost() } }),
    );

    await page.goto('/en/blog/old-books-link');

    await expect(page).toHaveURL(/\/en\/blog\/books-reach-bamenda$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Books reach Bamenda' }),
    ).toBeVisible();
  });

  test('a missing article says so, and a failed load offers a retry', async ({ page }) => {
    await page.route('**/api/v1/public/blog-posts/gone', (route) =>
      route.fulfill({ status: 404, json: { success: false, message: 'Blog article not found.' } }),
    );
    let attempts = 0;
    await page.route('**/api/v1/public/blog-posts/busy', (route) => {
      attempts += 1;
      return attempts === 1
        ? route.fulfill({ status: 429, json: { message: 'Too Many Attempts.' } })
        : route.fulfill({ json: { success: true, data: blogPost({ current_slug: 'busy' }) } });
    });

    await page.goto('/fr/blog/gone');
    await expect(page.getByRole('heading', { name: 'Ce récit est introuvable.' })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

    await page.goto('/en/blog/busy');
    await expect(page.getByRole('heading', { name: 'Stories could not be loaded.' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Books reach Bamenda' }),
    ).toBeVisible();
  });

  test('the blog list waits for typing, pages through every post and speaks French', async ({
    page,
  }) => {
    const searches: string[] = [];
    await page.route('**/api/v1/public/blog/options', (route) =>
      route.fulfill({ json: { success: true, data: { categories: [], tags: [] } } }),
    );
    await page.route('**/api/v1/public/blog-posts?*', (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get('search')) searches.push(params.get('search') as string);
      return route.fulfill({ json: listPage(Number(params.get('page') ?? 1), 14, 12) });
    });

    await page.goto('/fr/blog');

    await expect(page.getByText('12 sur 14')).toBeVisible();
    await expect(page.getByText('Publié 10 déc. 2026').first()).toBeVisible();
    await page.getByRole('button', { name: 'Afficher plus de récits' }).click();
    await expect(page.getByText('14 sur 14')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Afficher plus de récits' })).toHaveCount(0);

    await page.getByRole('searchbox', { name: 'Rechercher' }).pressSequentially('frais scolaires', {
      delay: 40,
    });
    await expect.poll(() => searches).toEqual(['frais scolaires']);
    await page.waitForTimeout(600);
    expect(searches).toEqual(['frais scolaires']);
  });

  test('a list that cannot load shows an error with a retry, not an empty blog', async ({
    page,
  }) => {
    let calls = 0;
    await page.route('**/api/v1/public/blog/options', (route) =>
      route.fulfill({ json: { success: true, data: { categories: [], tags: [] } } }),
    );
    await page.route('**/api/v1/public/blog-posts?*', (route) => {
      calls += 1;
      return calls === 1
        ? route.fulfill({ status: 429, json: { message: 'Too Many Attempts.' } })
        : route.fulfill({ json: listPage(1, 2, 12) });
    });

    await page.goto('/en/blog');

    await expect(page.getByRole('heading', { name: 'Stories could not be loaded.' })).toBeVisible();
    await expect(page.getByText('No stories match this view yet.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Showing 2 of 2')).toBeVisible();
  });
});

test.describe('staff blog editor', () => {
  test.skip(({ isMobile }) => isMobile, 'The editor is checked on desktop');

  const EDITOR = [
    'blog_posts.view',
    'blog_posts.create',
    'blog_posts.update',
    'blog_posts.publish',
  ];

  test('a public link changes only after the warning is confirmed', async ({ page }) => {
    const log = await mockStaffBlog(page, [...EDITOR, 'blog_posts.change_link']);
    await page.goto('/en/staff/blog');

    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('This link has been public.', { exact: false })).toBeVisible();

    await dialog.getByRole('button', { name: 'Change link' }).click();
    const change = dialog.getByTestId('blog-link-change');
    await expect(change).toContainText('the old link redirects to the new one');
    await change.getByRole('textbox').fill('books-arrive-in-bamenda');

    await dialog.getByRole('button', { name: 'Save Post' }).click();
    await expect(change.getByRole('alert')).toBeVisible();
    expect(log.updates).toHaveLength(0);

    await change.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Save Post' }).click();
    await expect.poll(() => log.updates.length).toBe(1);
    expect(log.updates[0]).toMatchObject({
      slug: { en: 'books-arrive-in-bamenda' },
      confirm_link_change: true,
    });
    expect(log.updates[0]).not.toHaveProperty('published_at');
  });

  test('without the link permission the public link stays locked', async ({ page }) => {
    await mockStaffBlog(page, EDITOR);
    await page.goto('/en/staff/blog');

    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('You do not have permission to change the link')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Change link' })).toHaveCount(0);
  });

  test('the toolbar formats text and media are inserted after the current paragraph', async ({
    page,
  }) => {
    const log = await mockStaffBlog(page, EDITOR);
    await page.goto('/en/staff/blog');

    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    const text = dialog.getByRole('textbox', { name: 'Article text' });

    await text.fill('First paragraph here.\n\nSecond paragraph.');
    await text.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(0, 5));
    await dialog.getByRole('button', { name: 'Bold' }).click();
    await expect(text).toHaveValue('**First** paragraph here.\n\nSecond paragraph.');

    // The cursor stays in the first paragraph after formatting, so the photo goes after it.
    await dialog
      .getByTestId('blog-media-item')
      .first()
      .getByRole('button', { name: 'Insert in text' })
      .click();
    await expect(text).toHaveValue(
      '**First** paragraph here.\n\n{{media:photo-1}}\n\nSecond paragraph.',
    );
    await expect(dialog.getByTestId('blog-media-item').first()).toContainText('In the text');
    await expect(dialog.getByTestId('blog-media-item').nth(1)).toContainText('Not in the text yet');

    await dialog.getByRole('tab', { name: 'Preview' }).click();
    const preview = dialog.getByTestId('blog-body-preview');
    await expect(preview.locator('strong')).toHaveText('First');
    await expect(preview.getByRole('img', { name: 'Pupils holding new books' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Save Post' }).click();
    await expect.poll(() => log.updates.length).toBe(1);
    expect((log.updates[0].body as { en: string }).en).toContain('{{media:photo-1}}');
    expect((log.updates[0].media as Array<{ key: string }>).map((item) => item.key)).toEqual([
      'photo-1',
      'video-1',
    ]);
  });

  test('closing the editor with unsaved changes asks first', async ({ page }) => {
    await mockStaffBlog(page, EDITOR);
    await page.goto('/en/staff/blog');

    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Excerpt' }).fill('A changed excerpt.');

    page.once('dialog', (prompt) => {
      expect(prompt.message()).toContain('unsaved changes');
      void prompt.dismiss();
    });
    // The form's own Cancel button; the dialog's close button shares its name.
    await dialog.getByRole('button', { name: 'Cancel' }).last().click();
    await expect(dialog).toBeVisible();

    page.once('dialog', (prompt) => void prompt.accept());
    await dialog.getByRole('button', { name: 'Cancel' }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('deleting needs the delete permission and a confirmation', async ({ page }) => {
    const log = await mockStaffBlog(page, [...EDITOR, 'blog_posts.delete']);
    await page.goto('/en/staff/blog');

    await page.getByRole('button', { name: 'Open', exact: true }).first().click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('Delete this post?');
    expect(log.deletes).toHaveLength(0);

    await confirm.getByRole('button', { name: 'Delete post' }).click();
    await expect.poll(() => log.deletes).toEqual(['post-live']);
  });

  test('without the delete permission there is no delete button', async ({ page }) => {
    await mockStaffBlog(page, EDITOR);
    await page.goto('/en/staff/blog');

    await page.getByRole('button', { name: 'Open', exact: true }).first().click();
    await expect(page.getByRole('button', { name: 'Edit', exact: true }).last()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  });

  test('the moderation queue asks for every post in review', async ({ page }) => {
    const log = await mockStaffBlog(page, EDITOR);
    await page.goto('/en/staff/blog');

    await page.getByRole('tab', { name: 'Moderation queue' }).click();
    await expect
      .poll(() => log.listQueries.some((query) => query.get('status') === 'review'))
      .toBe(true);
  });
});
