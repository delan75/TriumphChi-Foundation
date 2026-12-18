import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Lock,
  Quote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useBlocker } from 'react-router-dom';
import { ArticleContent, type ArticleMediaItem } from '../../../components/blog/ArticleContent';
import {
  mediaToken,
  placedMediaKeys,
  readingMinutes,
  removeMediaLines,
} from '../../../components/blog/articleMarkdown';
import { DashboardPanel } from '../../../components/staff/DashboardPanel';
import { cn } from '../../../components/ui/cn';
import {
  apiUploadBlogMedia,
  type BlogOptionsResponse,
  type BlogPostMediaRecord,
  type BlogPostPayload,
  type BlogPostRecord,
  type LocalizedText,
} from '../../../lib/api';
import { slugify } from '../../../lib/slugify';
import { fillBlogCopy, type BlogCopy } from '../blogContent';
import {
  insertBlockAfterParagraph,
  prefixLines,
  wrapSelection,
  type TextEdit,
} from '../markdownEditing';

interface BlogEditorPanelProps {
  copy: BlogCopy;
  mode: 'create' | 'edit';
  post: BlogPostRecord | null;
  options?: BlogOptionsResponse;
  isWorking: boolean;
  error?: string | null;
  canPublish: boolean;
  canChangeLink: boolean;
  surface?: 'panel' | 'plain';
  onClose: () => void;
  onSubmit: (payload: BlogPostPayload) => Promise<void>;
  /** Told whenever the form gains or loses unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void;
}

type LocaleKey = 'en' | 'fr';
type EditorMedia = BlogPostMediaRecord & { key: string };

interface EditorState {
  title: LocalizedText;
  slug: LocalizedText;
  excerpt: LocalizedText;
  body: LocalizedText;
  seoTitle: LocalizedText;
  seoDescription: LocalizedText;
  imageAlt: LocalizedText;
  imagePath: string;
  categoryId: string;
  tagIds: number[];
  status: NonNullable<BlogPostPayload['status']>;
  isFeatured: boolean;
  media: EditorMedia[];
  publishAt: string;
}

type LocalizedField =
  'title' | 'slug' | 'excerpt' | 'body' | 'seoTitle' | 'seoDescription' | 'imageAlt';

const LOCALES: LocaleKey[] = ['en', 'fr'];
const allowedImageExtensions = ['jpg', 'jpeg', 'png', 'webp', 'svg'];
const allowedMediaExtensions = ['jpg', 'jpeg', 'png', 'webp', 'svg', 'mp4', 'webm', 'mov'];
const imageAccept = allowedImageExtensions.map((extension) => `.${extension}`).join(',');
const mediaAccept = allowedMediaExtensions.map((extension) => `.${extension}`).join(',');
const SEO_TITLE_LIMIT = 60;
const SEO_DESCRIPTION_LIMIT = 160;

export function BlogEditorPanel({
  copy,
  mode,
  post,
  options,
  isWorking,
  error,
  canPublish,
  canChangeLink,
  surface = 'panel',
  onClose,
  onSubmit,
  onDirtyChange,
}: BlogEditorPanelProps) {
  // The editor starts from the post once; the page remounts it for another post,
  // so a background refresh never overwrites what is being typed.
  const [initial] = useState(() => stateFromPost(post));
  const [form, setForm] = useState<EditorState>(initial);
  const [activeLocale, setActiveLocale] = useState<LocaleKey>('en');
  const [bodyView, setBodyView] = useState<'write' | 'preview'>('write');
  const [autoSlug, setAutoSlug] = useState<Record<LocaleKey, boolean>>(() => ({
    en: !post?.link_has_been_public && (!post || post.slug.en === slugify(post.title.en ?? '')),
    fr: !post?.link_has_been_public && (!post || post.slug.fr === slugify(post.title.fr ?? '')),
  }));
  const [linkEditing, setLinkEditing] = useState(false);
  const [linkConfirmed, setLinkConfirmed] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const cursorRef = useRef<Record<LocaleKey, number>>({ en: 0, fr: 0 });

  const linkLocked = Boolean(post?.link_has_been_public);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initial), [form, initial]);
  const linkChanged = LOCALES.some(
    (locale) => (form.slug[locale] ?? '') !== (initial.slug[locale] ?? ''),
  );
  const body = form.body[activeLocale] ?? '';
  const placedKeys = useMemo(() => new Set(placedMediaKeys(body)), [body]);
  const publishAtDate = form.publishAt ? new Date(form.publishAt) : null;
  const isScheduled =
    form.status === 'published' && publishAtDate !== null && publishAtDate.getTime() > Date.now();

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Closing or reloading the tab with unsaved changes asks the browser to confirm.
  useEffect(() => {
    if (!dirty) {
      return;
    }

    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };

    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Leaving the page inside the app asks too.
  const blocker = useBlocker(dirty);

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      return;
    }

    if (window.confirm(copy.form.unsavedChanges)) {
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker, copy.form.unsavedChanges]);

  const availableStatuses = useMemo(() => {
    const statuses = options?.statuses ?? [];

    if (canPublish) {
      return statuses;
    }

    // Writers without publishing rights still see the current status.
    return statuses.filter(
      (item) => ['draft', 'review'].includes(item.value) || item.value === initial.status,
    );
  }, [canPublish, initial.status, options?.statuses]);

  function update<K extends keyof EditorState>(key: K, value: EditorState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateLocalized(key: LocalizedField, value: string) {
    setForm((current) => ({ ...current, [key]: { ...current[key], [activeLocale]: value } }));
  }

  function updateTitle(value: string) {
    setForm((current) => ({
      ...current,
      title: { ...current.title, [activeLocale]: value },
      slug: autoSlug[activeLocale]
        ? { ...current.slug, [activeLocale]: slugify(value) }
        : current.slug,
    }));
  }

  function updateMedia(key: string, change: (item: EditorMedia) => EditorMedia) {
    setForm((current) => ({
      ...current,
      media: current.media.map((item) => (item.key === key ? change(item) : item)),
    }));
  }

  function rememberCursor() {
    if (bodyRef.current) {
      cursorRef.current[activeLocale] = bodyRef.current.selectionEnd;
    }
  }

  function applyBodyEdit(edit: TextEdit) {
    updateLocalized('body', edit.text);
    cursorRef.current[activeLocale] = edit.selectionEnd;

    requestAnimationFrame(() => {
      const textarea = bodyRef.current;
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
      }
    });
  }

  function format(action: (text: string, start: number, end: number) => TextEdit) {
    const textarea = bodyRef.current;
    const start = textarea?.selectionStart ?? body.length;
    const end = textarea?.selectionEnd ?? body.length;

    applyBodyEdit(action(body, start, end));
  }

  function insertMedia(key: string) {
    setMediaPickerOpen(false);
    setBodyView('write');
    applyBodyEdit(
      insertBlockAfterParagraph(
        body,
        cursorRef.current[activeLocale] ?? body.length,
        mediaToken(key),
      ),
    );
  }

  function removeMedia(item: EditorMedia) {
    const placedSomewhere = LOCALES.some((locale) =>
      placedMediaKeys(form.body[locale]).includes(item.key),
    );

    if (placedSomewhere && !window.confirm(copy.form.removeMediaPlaced)) {
      return;
    }

    setForm((current) => ({
      ...current,
      media: current.media.filter((entry) => entry.key !== item.key),
      body: Object.fromEntries(
        LOCALES.map((locale) => [
          locale,
          current.body[locale]
            ? removeMediaLines(current.body[locale] ?? '', item.key)
            : current.body[locale],
        ]),
      ) as LocalizedText,
    }));
  }

  function keepCurrentLink() {
    update('slug', initial.slug);
    setLinkEditing(false);
    setLinkConfirmed(false);
    setLinkError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (linkLocked && linkChanged && !linkConfirmed) {
      setLinkEditing(true);
      setLinkError(copy.form.changeLinkConfirm);
      return;
    }

    setLinkError(null);
    await onSubmit(
      toPayload(form, initial, {
        canPublish,
        confirmLink: linkLocked && linkChanged && linkConfirmed,
      }),
    );
  }

  async function handleFeaturedUpload(event: ChangeEvent<HTMLInputElement>) {
    const [file] = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (!file) {
      return;
    }

    if (!isAllowedMediaName(file.name, allowedImageExtensions)) {
      setUploadError(fillBlogCopy(copy.form.featuredBlocked, { file: file.name }));
      return;
    }

    setUploadError(null);
    setIsUploadingMedia(true);

    try {
      const [uploaded] = await apiUploadBlogMedia([file]);

      if (uploaded) {
        setForm((current) => ({
          ...current,
          imagePath: uploaded.url,
          imageAlt: { en: uploaded.alt?.en ?? '', fr: uploaded.alt?.fr ?? '' },
        }));
      }
    } catch (uploadFailure) {
      setUploadError(
        uploadFailure instanceof Error ? uploadFailure.message : copy.form.uploadFailed,
      );
    } finally {
      setIsUploadingMedia(false);
    }
  }

  async function handleArticleMediaUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (!files.length) {
      return;
    }

    const blocked = files.find((file) => !isAllowedMediaName(file.name));

    if (blocked) {
      setUploadError(fillBlogCopy(copy.form.uploadBlocked, { file: blocked.name }));
      return;
    }

    setUploadError(null);
    setIsUploadingMedia(true);

    try {
      const uploaded = await apiUploadBlogMedia(files);
      setForm((current) => ({
        ...current,
        media: [
          ...current.media,
          ...uploaded.map((item) => ({
            key: item.key ?? newMediaKey(),
            type: item.type,
            url: item.url,
            title: item.title,
            alt: item.alt,
            caption: item.caption,
            credit: item.credit,
            layout: item.layout ?? 'full',
          })),
        ],
      }));
    } catch (uploadFailure) {
      setUploadError(
        uploadFailure instanceof Error ? uploadFailure.message : copy.form.uploadFailed,
      );
    } finally {
      setIsUploadingMedia(false);
    }
  }

  const previewMedia: ArticleMediaItem[] = form.media.map((item) => ({
    key: item.key,
    type: item.type,
    url: item.url,
    title: localizedValue(item.title, activeLocale),
    alt: localizedValue(item.alt, activeLocale),
    caption: localizedValue(item.caption, activeLocale),
    credit: item.credit,
    layout: item.layout,
  }));

  const toolbar: Array<{ label: string; icon: typeof Bold; run: () => void }> = [
    {
      label: copy.form.toolbar.heading,
      icon: Heading2,
      run: () => format((text, start, end) => prefixLines(text, start, end, () => '## ')),
    },
    {
      label: copy.form.toolbar.subheading,
      icon: Heading3,
      run: () => format((text, start, end) => prefixLines(text, start, end, () => '### ')),
    },
    {
      label: copy.form.toolbar.bold,
      icon: Bold,
      run: () =>
        format((text, start, end) =>
          wrapSelection(text, start, end, '**', '**', copy.form.toolbar.bold),
        ),
    },
    {
      label: copy.form.toolbar.italic,
      icon: Italic,
      run: () =>
        format((text, start, end) =>
          wrapSelection(text, start, end, '*', '*', copy.form.toolbar.italic),
        ),
    },
    {
      label: copy.form.toolbar.link,
      icon: Link2,
      run: () =>
        format((text, start, end) =>
          wrapSelection(text, start, end, '[', '](https://)', copy.form.linkTextPlaceholder),
        ),
    },
    {
      label: copy.form.toolbar.bulletList,
      icon: List,
      run: () => format((text, start, end) => prefixLines(text, start, end, () => '- ')),
    },
    {
      label: copy.form.toolbar.numberedList,
      icon: ListOrdered,
      run: () =>
        format((text, start, end) => prefixLines(text, start, end, (index) => `${index + 1}. `)),
    },
    {
      label: copy.form.toolbar.quote,
      icon: Quote,
      run: () => format((text, start, end) => prefixLines(text, start, end, () => '> ')),
    },
  ];

  const linkBase = `${typeof window === 'undefined' ? '' : window.location.origin}/${activeLocale}/blog/`;

  const formContent = (
    <form className="space-y-5" onSubmit={handleSubmit}>
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-100 bg-red-50 p-3 text-sm font-bold text-red-700"
        >
          {error}
        </div>
      ) : null}

      <div className="flex rounded-md bg-ink-50 p-1" role="tablist" aria-label={copy.form.body}>
        {LOCALES.map((locale) => (
          <button
            key={locale}
            type="button"
            role="tab"
            aria-selected={activeLocale === locale}
            onClick={() => setActiveLocale(locale)}
            className={cn(
              'focus-ring min-h-10 flex-1 rounded-md text-sm font-black transition',
              activeLocale === locale
                ? 'bg-white text-foundation-800 shadow-xs'
                : 'text-ink-500 hover:text-ink-900',
            )}
          >
            {locale === 'en' ? copy.form.english : copy.form.french}
          </button>
        ))}
      </div>

      <TextInput
        label={copy.form.title}
        value={form.title[activeLocale] ?? ''}
        required={activeLocale === 'en'}
        maxLength={180}
        onChange={updateTitle}
      />

      <LinkField
        copy={copy}
        linkBase={linkBase}
        slug={form.slug[activeLocale] ?? ''}
        locked={linkLocked}
        editing={linkEditing}
        confirmed={linkConfirmed}
        canChangeLink={canChangeLink}
        error={linkError}
        onStartChange={() => {
          setLinkEditing(true);
          setLinkError(null);
        }}
        onKeep={keepCurrentLink}
        onConfirmChange={(value) => {
          setLinkConfirmed(value);
          setLinkError(null);
        }}
        onChange={(value) => {
          setAutoSlug((current) => ({ ...current, [activeLocale]: false }));
          updateLocalized('slug', value);
        }}
        onBlur={() => updateLocalized('slug', slugify(form.slug[activeLocale] ?? ''))}
      />

      <TextArea
        label={copy.form.excerpt}
        value={form.excerpt[activeLocale] ?? ''}
        rows={3}
        maxLength={500}
        onChange={(value) => updateLocalized('excerpt', value)}
      />

      <section className="rounded-md border border-ink-200 bg-white" aria-label={copy.form.body}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-3 py-2">
          <span className="text-xs font-black uppercase text-ink-500">{copy.form.body}</span>
          <div
            className="flex rounded-md bg-ink-50 p-0.5"
            role="tablist"
            aria-label={copy.form.body}
          >
            {(['write', 'preview'] as const).map((view) => (
              <button
                key={view}
                type="button"
                role="tab"
                aria-selected={bodyView === view}
                onClick={() => setBodyView(view)}
                className={cn(
                  'focus-ring min-h-9 rounded-md px-3 text-xs font-black transition',
                  bodyView === view
                    ? 'bg-white text-foundation-800 shadow-xs'
                    : 'text-ink-500 hover:text-ink-900',
                )}
              >
                {view === 'write' ? copy.form.write : copy.form.preview}
              </button>
            ))}
          </div>
        </div>

        {bodyView === 'write' ? (
          <>
            <div
              className="relative flex flex-wrap gap-1 border-b border-ink-100 px-2 py-1.5"
              role="toolbar"
              aria-label={copy.form.toolbar.label}
            >
              {toolbar.map(({ label, icon: Icon, run }) => (
                <ToolbarButton key={label} label={label} onClick={run}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </ToolbarButton>
              ))}
              <ToolbarButton
                label={copy.form.toolbar.insertMedia}
                expanded={mediaPickerOpen}
                onClick={() => {
                  rememberCursor();
                  setMediaPickerOpen((open) => !open);
                }}
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
              </ToolbarButton>

              {mediaPickerOpen ? (
                <div className="absolute left-2 right-2 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-md border border-ink-200 bg-white p-2 shadow-lg sm:left-auto sm:w-80">
                  {form.media.length === 0 ? (
                    <p className="p-2 text-sm font-semibold text-ink-500">
                      {copy.form.insertMediaEmpty}
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {form.media.map((item) => (
                        <li key={item.key}>
                          <button
                            type="button"
                            onClick={() => insertMedia(item.key)}
                            className="focus-ring flex w-full items-center gap-3 rounded-md p-2 text-left text-sm font-bold text-ink-800 transition hover:bg-foundation-50"
                          >
                            <MediaThumb item={item} className="h-10 w-14 shrink-0" />
                            <span className="min-w-0 flex-1 truncate">
                              {localizedValue(item.title, activeLocale) || fileName(item.url)}
                            </span>
                            {placedKeys.has(item.key) ? (
                              <span className="shrink-0 text-xs font-bold text-foundation-700">
                                {copy.form.placedInText}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
            <textarea
              ref={bodyRef}
              aria-label={copy.form.body}
              value={body}
              rows={16}
              required={activeLocale === 'en'}
              maxLength={50000}
              onChange={(event) => updateLocalized('body', event.target.value)}
              onSelect={rememberCursor}
              onKeyUp={rememberCursor}
              onClick={rememberCursor}
              className="focus-ring block w-full resize-y rounded-b-md border-0 px-3 py-3 text-sm font-medium leading-7 text-ink-800"
            />
          </>
        ) : (
          <div className="max-h-[32rem] overflow-y-auto px-4 py-4" data-testid="blog-body-preview">
            {body.trim() ? (
              <ArticleContent
                body={body}
                media={previewMedia}
                size="compact"
                videoLabel={copy.form.media}
              />
            ) : (
              <p className="text-sm font-semibold text-ink-500">{copy.form.previewEmpty}</p>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 px-3 py-2 text-xs font-semibold text-ink-500">
          <span>{copy.form.markdownHelp}</span>
          <span className="font-bold">
            {fillBlogCopy(copy.form.readingEstimate, { minutes: readingMinutes(body) })}
          </span>
        </div>
      </section>

      <fieldset className="rounded-md border border-ink-100 bg-ink-50 p-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <legend className="text-xs font-black uppercase text-ink-500">{copy.form.media}</legend>
            <p className="mt-1 max-w-2xl text-xs font-semibold leading-5 text-ink-500">
              {copy.form.mediaHelp}
            </p>
          </div>
          <FileButton
            label={isUploadingMedia ? copy.form.uploadingMedia : copy.form.uploadMedia}
            accept={mediaAccept}
            multiple
            disabled={isUploadingMedia}
            onChange={handleArticleMediaUpload}
          />
        </div>
        {uploadError ? (
          <p
            role="alert"
            className="mt-3 rounded-md border border-red-100 bg-red-50 p-3 text-sm font-bold text-red-700"
          >
            {uploadError}
          </p>
        ) : null}

        <div className="mt-3 space-y-3">
          {form.media.map((item) => {
            const placed = placedKeys.has(item.key);

            return (
              <div
                key={item.key}
                data-testid="blog-media-item"
                className="grid gap-3 rounded-md border border-ink-100 bg-white p-3 shadow-xs sm:grid-cols-[140px_minmax(0,1fr)]"
              >
                <div className="space-y-2">
                  <MediaThumb item={item} className="h-24 w-full" />
                  <span
                    className={cn(
                      'block rounded-md px-2 py-1 text-center text-xs font-black',
                      placed
                        ? 'bg-foundation-50 text-foundation-800'
                        : 'bg-amber-50 text-amber-800',
                    )}
                  >
                    {placed ? copy.form.placedInText : copy.form.notPlaced}
                  </span>
                </div>
                <div className="min-w-0 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextInput
                      label={copy.form.mediaTitle}
                      value={item.title?.[activeLocale] ?? ''}
                      maxLength={180}
                      onChange={(value) =>
                        updateMedia(item.key, (current) => ({
                          ...current,
                          title: { ...(current.title ?? {}), [activeLocale]: value },
                        }))
                      }
                    />
                    <TextInput
                      label={copy.form.mediaAlt}
                      value={item.alt?.[activeLocale] ?? ''}
                      maxLength={180}
                      onChange={(value) =>
                        updateMedia(item.key, (current) => ({
                          ...current,
                          alt: { ...(current.alt ?? {}), [activeLocale]: value },
                        }))
                      }
                    />
                    <TextInput
                      label={copy.form.mediaCaption}
                      value={item.caption?.[activeLocale] ?? ''}
                      maxLength={300}
                      onChange={(value) =>
                        updateMedia(item.key, (current) => ({
                          ...current,
                          caption: { ...(current.caption ?? {}), [activeLocale]: value },
                        }))
                      }
                    />
                    <TextInput
                      label={copy.form.mediaCredit}
                      value={item.credit ?? ''}
                      maxLength={180}
                      onChange={(value) =>
                        updateMedia(item.key, (current) => ({ ...current, credit: value }))
                      }
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="block min-w-40">
                      <span className="text-xs font-black uppercase text-ink-500">
                        {copy.form.mediaLayout}
                      </span>
                      <select
                        value={item.layout ?? 'full'}
                        onChange={(event) =>
                          updateMedia(item.key, (current) => ({
                            ...current,
                            layout: event.target.value as EditorMedia['layout'],
                          }))
                        }
                        className="focus-ring mt-1 h-10 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
                      >
                        {(['full', 'inset', 'side'] as const).map((layout) => (
                          <option key={layout} value={layout}>
                            {copy.form.layouts[layout]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => insertMedia(item.key)}
                      className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md bg-foundation-600 px-3 text-xs font-black text-white transition hover:bg-foundation-900"
                    >
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      {copy.form.insertMedia}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMedia(item)}
                      className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md border border-red-200 px-3 text-xs font-black text-red-700 transition hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {copy.form.removeMedia}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-3 rounded-md border border-ink-100 bg-ink-50 p-3 sm:grid-cols-[160px_minmax(0,1fr)]">
        <div className="flex h-28 items-center justify-center overflow-hidden rounded-md border border-ink-100 bg-white">
          {form.imagePath ? (
            <img src={form.imagePath} alt="" className="h-full w-full object-contain" />
          ) : (
            <ImagePlus className="h-6 w-6 text-ink-300" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black uppercase text-ink-500">{copy.form.imagePath}</p>
            <div className="flex flex-wrap gap-2">
              <FileButton
                label={isUploadingMedia ? copy.form.uploadingMedia : copy.form.uploadMedia}
                accept={imageAccept}
                disabled={isUploadingMedia}
                onChange={handleFeaturedUpload}
              />
              {form.imagePath ? (
                <button
                  type="button"
                  onClick={() => update('imagePath', '')}
                  className="focus-ring inline-flex min-h-10 items-center gap-1 rounded-md border border-ink-200 bg-white px-3 text-xs font-black text-ink-700 transition hover:bg-ink-50"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  {copy.form.removeMedia}
                </button>
              ) : null}
            </div>
          </div>
          <TextInput
            label={copy.form.imageAlt}
            value={form.imageAlt[activeLocale] ?? ''}
            maxLength={180}
            onChange={(value) => updateLocalized('imageAlt', value)}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-black uppercase text-ink-500">{copy.form.category}</span>
          <select
            value={form.categoryId}
            onChange={(event) => update('categoryId', event.target.value)}
            className="focus-ring mt-1 h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
          >
            <option value="">-</option>
            {(options?.categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs font-black uppercase text-ink-500">{copy.form.status}</span>
          <select
            value={form.status}
            onChange={(event) => update('status', event.target.value as EditorState['status'])}
            className="focus-ring mt-1 h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
          >
            {availableStatuses.map((item) => (
              <option key={item.value} value={item.value}>
                {copy.statuses[item.value] ?? item.label}
              </option>
            ))}
          </select>
        </label>

        {form.status === 'published' && canPublish ? (
          <label className="block sm:col-span-2">
            <span className="text-xs font-black uppercase text-ink-500">
              {copy.form.publishDate}
            </span>
            <input
              type="datetime-local"
              value={form.publishAt}
              onChange={(event) => update('publishAt', event.target.value)}
              className="focus-ring mt-1 h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800 sm:max-w-xs"
            />
            <span
              className={cn(
                'mt-1 block text-xs font-semibold',
                isScheduled ? 'text-amber-700' : 'text-ink-500',
              )}
            >
              {isScheduled ? copy.form.scheduledHint : copy.form.publishDateHint}
            </span>
          </label>
        ) : null}
      </div>

      <fieldset className="rounded-md border border-ink-100 p-3">
        <legend className="px-1 text-xs font-black uppercase text-ink-500">{copy.form.tags}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(options?.tags ?? []).map((tag) => (
            <label
              key={tag.id}
              className="inline-flex min-h-10 items-center gap-2 rounded-md border border-ink-200 px-3 text-sm font-bold text-ink-700"
            >
              <input
                type="checkbox"
                checked={form.tagIds.includes(tag.id)}
                onChange={(event) =>
                  update(
                    'tagIds',
                    event.target.checked
                      ? [...form.tagIds, tag.id]
                      : form.tagIds.filter((id) => id !== tag.id),
                  )
                }
                className="h-4 w-4 rounded-sm border-ink-300 text-foundation-700"
              />
              {tag.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="inline-flex min-h-11 items-center gap-2 rounded-md border border-ink-200 px-3 text-sm font-bold text-ink-700">
        <input
          type="checkbox"
          checked={form.isFeatured}
          onChange={(event) => update('isFeatured', event.target.checked)}
          className="h-4 w-4 rounded-sm border-ink-300 text-foundation-700"
        />
        {copy.form.featured}
      </label>

      <TextInput
        label={copy.form.seoTitle}
        value={form.seoTitle[activeLocale] ?? ''}
        maxLength={180}
        counter={{ limit: SEO_TITLE_LIMIT, template: copy.form.characters }}
        onChange={(value) => updateLocalized('seoTitle', value)}
      />
      <TextArea
        label={copy.form.seoDescription}
        value={form.seoDescription[activeLocale] ?? ''}
        rows={3}
        maxLength={220}
        counter={{ limit: SEO_DESCRIPTION_LIMIT, template: copy.form.characters }}
        onChange={(value) => updateLocalized('seoDescription', value)}
      />

      <div className="sticky bottom-0 -mx-1 flex flex-wrap justify-end gap-2 border-t border-ink-100 bg-white px-1 pt-4">
        <button
          type="button"
          onClick={onClose}
          className="focus-ring min-h-11 rounded-md border border-ink-200 px-4 text-sm font-black text-ink-700 transition hover:bg-ink-50"
        >
          {copy.cancel}
        </button>
        <button
          type="submit"
          disabled={isWorking || isUploadingMedia}
          className="focus-ring min-h-11 rounded-md bg-foundation-600 px-4 text-sm font-black text-white transition hover:bg-foundation-900 disabled:opacity-50"
        >
          {isWorking ? copy.saving : copy.save}
        </button>
      </div>
    </form>
  );

  if (surface === 'plain') {
    return formContent;
  }

  return (
    <DashboardPanel
      title={mode === 'create' ? copy.form.titleCreate : copy.form.titleEdit}
      className="min-w-0"
      bodyClassName="min-w-0"
    >
      {formContent}
    </DashboardPanel>
  );
}

function LinkField({
  copy,
  linkBase,
  slug,
  locked,
  editing,
  confirmed,
  canChangeLink,
  error,
  onStartChange,
  onKeep,
  onConfirmChange,
  onChange,
  onBlur,
}: {
  copy: BlogCopy;
  linkBase: string;
  slug: string;
  locked: boolean;
  editing: boolean;
  confirmed: boolean;
  canChangeLink: boolean;
  error: string | null;
  onStartChange: () => void;
  onKeep: () => void;
  onConfirmChange: (confirmed: boolean) => void;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const input = (
    <label className="block">
      <span className="text-xs font-black uppercase text-ink-500">{copy.form.slug}</span>
      <div className="mt-1 flex min-w-0 items-center overflow-hidden rounded-md border border-ink-200 bg-white focus-within:ring-2 focus-within:ring-foundation-500">
        <span className="hidden shrink-0 truncate bg-ink-50 px-3 py-3 text-xs font-semibold text-ink-500 sm:block sm:max-w-[45%]">
          {linkBase}
        </span>
        <input
          value={slug}
          maxLength={180}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          className="h-11 min-w-0 flex-1 border-0 px-3 text-sm font-semibold text-ink-800 focus:outline-none"
        />
      </div>
    </label>
  );

  if (!locked) {
    return (
      <div>
        {input}
        <p className="mt-1 text-xs font-semibold text-ink-500">{copy.form.linkDraftHint}</p>
      </div>
    );
  }

  if (!editing) {
    return (
      <div className="rounded-md border border-ink-100 bg-ink-50 p-3">
        <p className="text-xs font-black uppercase text-ink-500">{copy.form.linkPreview}</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2 text-sm font-bold text-ink-800">
            <Lock className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
            <span className="break-all">
              {linkBase}
              {slug}
            </span>
          </p>
          {canChangeLink ? (
            <button
              type="button"
              onClick={onStartChange}
              className="focus-ring inline-flex min-h-10 items-center rounded-md border border-ink-200 bg-white px-3 text-xs font-black text-ink-700 transition hover:bg-ink-50"
            >
              {copy.form.changeLink}
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-xs font-semibold text-ink-500">
          {canChangeLink ? copy.form.linkLockedHint : copy.form.linkNoPermission}
        </p>
      </div>
    );
  }

  return (
    <div
      className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-3"
      data-testid="blog-link-change"
    >
      <p className="text-sm font-black text-amber-900">{copy.form.changeLinkTitle}</p>
      <p className="text-sm font-semibold leading-6 text-amber-900">
        {copy.form.changeLinkWarning}
      </p>
      {input}
      <label className="flex items-start gap-2 text-sm font-bold text-amber-900">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => onConfirmChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 rounded-sm border-amber-400 text-foundation-700"
        />
        {copy.form.changeLinkConfirm}
      </label>
      {error ? (
        <p role="alert" className="text-sm font-black text-red-700">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onKeep}
        className="focus-ring inline-flex min-h-10 items-center rounded-md border border-amber-300 bg-white px-3 text-xs font-black text-amber-900 transition hover:bg-amber-100"
      >
        {copy.form.keepLink}
      </button>
    </div>
  );
}

function ToolbarButton({
  label,
  expanded,
  onClick,
  children,
}: {
  label: string;
  expanded?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-expanded={expanded}
      // Keep the text selection while clicking a toolbar button.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'focus-ring inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-600 transition hover:bg-ink-50 hover:text-ink-900',
        expanded ? 'bg-foundation-50 text-foundation-800' : '',
      )}
    >
      {children}
    </button>
  );
}

function FileButton({
  label,
  accept,
  multiple,
  disabled,
  onChange,
}: {
  label: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md bg-white px-3 text-xs font-black text-foundation-800 shadow-xs transition focus-within:ring-2 focus-within:ring-foundation-500 hover:bg-foundation-50">
      <Upload className="h-4 w-4" aria-hidden="true" />
      {label}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        disabled={disabled}
        onChange={onChange}
      />
    </label>
  );
}

function MediaThumb({ item, className }: { item: EditorMedia; className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center justify-center overflow-hidden rounded-md bg-ink-100',
        className,
      )}
    >
      {item.type === 'video' ? (
        <video
          src={item.url}
          className="h-full w-full object-contain"
          preload="metadata"
          muted
          aria-hidden="true"
        />
      ) : (
        <img src={item.url} alt="" className="h-full w-full object-contain" loading="lazy" />
      )}
    </div>
  );
}

function TextInput({
  label,
  value,
  required,
  maxLength,
  counter,
  onChange,
}: {
  label: string;
  value: string;
  required?: boolean;
  maxLength?: number;
  counter?: { limit: number; template: string };
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-xs font-black uppercase text-ink-500">
        {label}
        {counter ? <Counter value={value} {...counter} /> : null}
      </span>
      <input
        value={value}
        required={required}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring mt-1 h-11 w-full rounded-md border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-800"
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  rows,
  required,
  maxLength,
  counter,
  onChange,
}: {
  label: string;
  value: string;
  rows: number;
  required?: boolean;
  maxLength?: number;
  counter?: { limit: number; template: string };
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-xs font-black uppercase text-ink-500">
        {label}
        {counter ? <Counter value={value} {...counter} /> : null}
      </span>
      <textarea
        value={value}
        rows={rows}
        required={required}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring mt-1 w-full rounded-md border border-ink-200 bg-white px-3 py-3 text-sm font-semibold leading-6 text-ink-800"
      />
    </label>
  );
}

function Counter({ value, limit, template }: { value: string; limit: number; template: string }) {
  return (
    <span
      className={cn(
        'font-bold normal-case',
        value.length > limit ? 'text-amber-700' : 'text-ink-400',
      )}
    >
      {fillBlogCopy(template, { count: value.length, max: limit })}
    </span>
  );
}

function stateFromPost(post: BlogPostRecord | null): EditorState {
  const pair = (value?: LocalizedText | null): LocalizedText => ({
    en: value?.en ?? '',
    fr: value?.fr ?? '',
  });

  return {
    title: pair(post?.title),
    slug: pair(post?.slug),
    excerpt: pair(post?.excerpt),
    body: pair(post?.body),
    seoTitle: pair(post?.seo_title),
    seoDescription: pair(post?.seo_description),
    imageAlt: pair(post?.featured_image_alt),
    imagePath: post?.featured_image_path ?? '',
    categoryId: post?.category?.id ? String(post.category.id) : '',
    tagIds: post?.tags?.map((tag) => tag.id) ?? [],
    status: post?.status ?? 'draft',
    isFeatured: Boolean(post?.is_featured),
    media: (post?.media ?? []).map((item) => ({ ...item, key: item.key ?? newMediaKey() })),
    publishAt: toLocalInput(post?.published_at),
  };
}

function toPayload(
  form: EditorState,
  initial: EditorState,
  { canPublish, confirmLink }: { canPublish: boolean; confirmLink: boolean },
): BlogPostPayload {
  const payload: BlogPostPayload = {
    title: cleanLocalized(form.title),
    slug: cleanLocalized(form.slug),
    excerpt: cleanLocalized(form.excerpt),
    body: cleanLocalized(form.body),
    seo_title: cleanLocalized(form.seoTitle),
    seo_description: cleanLocalized(form.seoDescription),
    featured_image_alt: cleanLocalized(form.imageAlt),
    featured_image_path: form.imagePath.trim() || null,
    blog_category_id: form.categoryId ? Number(form.categoryId) : null,
    tag_ids: form.tagIds,
    status: form.status,
    is_featured: form.isFeatured,
    media: form.media
      .filter((item) => item.url?.trim())
      .map((item) => ({
        key: item.key,
        type: item.type ?? 'image',
        url: item.url.trim(),
        title: cleanLocalized(item.title ?? {}),
        alt: cleanLocalized(item.alt ?? {}),
        caption: cleanLocalized(item.caption ?? {}),
        credit: item.credit?.trim() || null,
        layout: item.layout ?? 'full',
      })),
  };

  // Send a publish date only when it was changed, so saving never shifts it.
  if (form.status === 'published' && canPublish && form.publishAt !== initial.publishAt) {
    payload.published_at = fromLocalInput(form.publishAt);
  }

  if (confirmLink) {
    payload.confirm_link_change = true;
  }

  return payload;
}

function cleanLocalized(value: LocalizedText): LocalizedText {
  return {
    en: value.en?.trim() || '',
    fr: value.fr?.trim() || null,
  };
}

function localizedValue(value: LocalizedText | null | undefined, locale: LocaleKey): string | null {
  return value?.[locale] || value?.en || null;
}

function toLocalInput(iso?: string | null): string {
  if (!iso) {
    return '';
  }

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const pad = (number: number) => String(number).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function newMediaKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function fileName(url: string): string {
  return decodeURIComponent(url.split('/').pop() ?? url);
}

function isAllowedMediaName(name: string, allowedExtensions = allowedMediaExtensions): boolean {
  const parts = name.toLowerCase().split('.').filter(Boolean);
  const extension = parts[parts.length - 1];

  if (!extension || !allowedExtensions.includes(extension)) {
    return false;
  }

  return !parts
    .slice(0, -1)
    .some((part) => ['sql', 'exe', 'php', 'js', 'bat', 'cmd', 'ps1', 'sh', 'vbs'].includes(part));
}
