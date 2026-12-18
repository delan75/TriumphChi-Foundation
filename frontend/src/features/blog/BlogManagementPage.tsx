import { FilePlus2, RefreshCcw } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DashboardPanel } from '../../components/staff/DashboardPanel';
import { DashboardFormModal } from '../../components/staff/DashboardFormModal';
import { PageHeader } from '../../components/ui/PageHeader';
import { cn } from '../../components/ui/cn';
import { readStoredAuthUser } from '../../lib/auth';
import type {
  BlogCategoryPayload,
  BlogPostListParams,
  BlogPostPayload,
  BlogTagPayload,
} from '../../lib/api';
import { isLocale } from '../../lib/i18n';
import { BlogDetailPanel } from './components/BlogDetailPanel';
import { BlogEditorPanel } from './components/BlogEditorPanel';
import { BlogFilters } from './components/BlogFilters';
import { BlogRecords } from './components/BlogRecords';
import { BlogSummaryCards } from './components/BlogSummaryCards';
import { TaxonomyRecords } from './components/TaxonomyRecords';
import { TaxonomyEditorPanel, taxonomyHeading } from './components/TaxonomyEditorPanel';
import { ModerationQueue } from './components/ModerationQueue';
import { blogContent, type BlogCopy } from './blogContent';
import {
  useBlogOptions,
  useBlogPost,
  useBlogPosts,
  useCreateBlogPost,
  useDeleteBlogPost,
  useTransitionBlogPostStatus,
  useUpdateBlogPost,
} from './useBlogPosts';
import {
  useCreateBlogCategory,
  useUpdateBlogCategory,
  useDeleteBlogCategory,
  useCreateBlogTag,
  useUpdateBlogTag,
  useDeleteBlogTag,
} from './useBlogTaxonomy';

type BlogTab = 'posts' | 'moderation' | 'categories' | 'tags';

const MODERATION_FILTERS: BlogPostListParams = {
  status: 'review',
  per_page: 50,
  sort: 'updated_at',
  direction: 'asc',
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function BlogManagementPage() {
  const { locale = 'en' } = useParams();
  const activeLocale = isLocale(locale) ? locale : 'en';
  const copy = blogContent[activeLocale];
  const user = readStoredAuthUser();
  const can = (permission: string) => user?.permissions?.includes(permission) ?? false;
  const canView = can('blog_posts.view');
  const canCreate = can('blog_posts.create');
  const canUpdate = can('blog_posts.update');
  const canPublish = can('blog_posts.publish');
  const canDelete = can('blog_posts.delete');
  const canChangeLink = can('blog_posts.change_link');
  const canManageCategories = can('blog_categories.manage');
  const canManageTags = can('blog_tags.manage');

  const [activeTab, setActiveTab] = useState<BlogTab>('posts');

  const [filters, setFilters] = useState<BlogPostListParams>({
    page: 1,
    per_page: 12,
    sort: 'created_at',
    direction: 'desc',
  });

  const [selectedPostUuid, setSelectedPostUuid] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  const [selectedTaxonomyUuid, setSelectedTaxonomyUuid] = useState<string | null>(null);
  const [taxonomyFormMode, setTaxonomyFormMode] = useState<'create' | 'edit' | null>(null);
  const [taxonomyError, setTaxonomyError] = useState<string | null>(null);

  const postsQuery = useBlogPosts(filters, canView);
  // The queue lists every post waiting for review, not only the current page.
  const moderationQuery = useBlogPosts(MODERATION_FILTERS, canView && activeTab === 'moderation');
  const optionsQuery = useBlogOptions(canView);
  const postQuery = useBlogPost(selectedPostUuid, canView && Boolean(selectedPostUuid));

  const createPost = useCreateBlogPost();
  const updatePost = useUpdateBlogPost();
  const transitionPost = useTransitionBlogPostStatus();
  const deletePost = useDeleteBlogPost();

  const createCategory = useCreateBlogCategory();
  const updateCategory = useUpdateBlogCategory();
  const deleteCategory = useDeleteBlogCategory();

  const createTag = useCreateBlogTag();
  const updateTag = useUpdateBlogTag();
  const deleteTag = useDeleteBlogTag();

  const posts = postsQuery.data?.data ?? [];
  const pagination = postsQuery.data?.meta;
  const selectedPost = postQuery.data ?? null;
  const taxonomyKind = activeTab === 'categories' ? 'category' : 'tag';
  const taxonomyItems =
    activeTab === 'categories'
      ? (optionsQuery.data?.categories ?? [])
      : (optionsQuery.data?.tags ?? []);
  const selectedTaxonomyItem =
    taxonomyItems.find((item) => item.uuid === selectedTaxonomyUuid) ?? null;
  const isWorking = createPost.isPending || updatePost.isPending || transitionPost.isPending;
  const isTaxonomyWorking =
    createCategory.isPending ||
    updateCategory.isPending ||
    deleteCategory.isPending ||
    createTag.isPending ||
    updateTag.isPending ||
    deleteTag.isPending;

  const pageLabel = useMemo(() => {
    if (!pagination) return '';
    return `${pagination.current_page} / ${pagination.last_page}`;
  }, [pagination]);

  const handleEditorDirty = useCallback((dirty: boolean) => setEditorDirty(dirty), []);

  function openEditor(mode: 'create' | 'edit', uuid: string | null) {
    setMutationError(null);
    setEditorDirty(false);
    setSelectedPostUuid(uuid);
    setFormMode(mode);
  }

  function closeEditor() {
    if (editorDirty && !window.confirm(copy.form.unsavedChanges)) {
      return;
    }

    setEditorDirty(false);
    setFormMode(null);
  }

  async function handleCreate(payload: BlogPostPayload) {
    setMutationError(null);
    try {
      const created = await createPost.mutateAsync(payload);
      setEditorDirty(false);
      setSelectedPostUuid(created.uuid);
      setFormMode(null);
    } catch (error) {
      setMutationError(errorMessage(error, copy.errors.save));
    }
  }

  async function handleUpdate(payload: BlogPostPayload) {
    if (!selectedPost) return;
    setMutationError(null);
    try {
      await updatePost.mutateAsync({ uuid: selectedPost.uuid, payload });
      setEditorDirty(false);
      setFormMode(null);
    } catch (error) {
      setMutationError(errorMessage(error, copy.errors.save));
    }
  }

  async function handleTransition(uuid: string, status: string) {
    setPanelError(null);
    try {
      await transitionPost.mutateAsync({ uuid, status });
    } catch (error) {
      setPanelError(errorMessage(error, copy.errors.status));
    }
  }

  async function handleDelete() {
    if (!selectedPost) return;
    setPanelError(null);
    try {
      await deletePost.mutateAsync(selectedPost.uuid);
      setSelectedPostUuid(null);
    } catch (error) {
      setPanelError(errorMessage(error, copy.errors.delete));
    }
  }

  async function handleSaveTaxonomy(payload: BlogCategoryPayload | BlogTagPayload) {
    setTaxonomyError(null);
    try {
      if (taxonomyFormMode === 'edit' && selectedTaxonomyUuid) {
        if (activeTab === 'categories') {
          await updateCategory.mutateAsync({ uuid: selectedTaxonomyUuid, payload });
        } else {
          await updateTag.mutateAsync({ uuid: selectedTaxonomyUuid, payload });
        }
      } else if (activeTab === 'categories') {
        await createCategory.mutateAsync(payload);
      } else {
        await createTag.mutateAsync(payload);
      }
      setTaxonomyFormMode(null);
    } catch (error) {
      setTaxonomyError(errorMessage(error, copy.errors.saveTaxonomy));
    }
  }

  async function handleDeleteTaxonomy(uuid: string) {
    const question =
      activeTab === 'categories'
        ? copy.taxonomy.deleteCategoryConfirm
        : copy.taxonomy.deleteTagConfirm;

    if (!window.confirm(question)) return;

    setTaxonomyError(null);
    try {
      if (activeTab === 'categories') {
        await deleteCategory.mutateAsync(uuid);
      } else {
        await deleteTag.mutateAsync(uuid);
      }
    } catch (error) {
      setTaxonomyError(errorMessage(error, copy.errors.deleteTaxonomy));
    }
  }

  if (!canView) {
    return (
      <section className="space-y-6">
        <PageHeader title={copy.title} description={copy.description} />
        <DashboardPanel title={copy.accessDeniedTitle}>
          <p className="text-sm leading-6 text-ink-500">{copy.accessDeniedBody}</p>
        </DashboardPanel>
      </section>
    );
  }

  const tabs: Array<{ key: BlogTab; label: string; visible: boolean }> = [
    { key: 'posts', label: copy.tabs.posts, visible: true },
    { key: 'moderation', label: copy.tabs.moderation, visible: true },
    { key: 'categories', label: copy.tabs.categories, visible: canManageCategories },
    { key: 'tags', label: copy.tabs.tags, visible: canManageTags },
  ];

  return (
    <section className="space-y-6">
      <PageHeader
        title={copy.title}
        description={copy.description}
        action={
          <div className="flex flex-wrap gap-2">
            {activeTab === 'posts' && canCreate ? (
              <HeaderButton icon onClick={() => openEditor('create', null)}>
                {copy.create}
              </HeaderButton>
            ) : null}
            {(activeTab === 'categories' && canManageCategories) ||
            (activeTab === 'tags' && canManageTags) ? (
              <HeaderButton
                icon
                onClick={() => {
                  setTaxonomyError(null);
                  setSelectedTaxonomyUuid(null);
                  setTaxonomyFormMode('create');
                }}
              >
                {taxonomyHeading(copy, taxonomyKind, 'create')}
              </HeaderButton>
            ) : null}
            <button
              type="button"
              onClick={() => {
                void postsQuery.refetch();
                void optionsQuery.refetch();
                if (activeTab === 'moderation') void moderationQuery.refetch();
              }}
              className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ink-200 bg-white px-4 text-sm font-bold text-ink-700 transition hover:bg-ink-50"
            >
              <RefreshCcw
                className={cn('h-4 w-4', postsQuery.isFetching ? 'animate-spin' : '')}
                aria-hidden="true"
              />
              {copy.refresh}
            </button>
          </div>
        }
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-ink-100 p-1 lg:w-fit" role="tablist">
        {tabs
          .filter((tab) => tab.visible)
          .map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => {
                setActiveTab(tab.key);
                setPanelError(null);
                setTaxonomyError(null);
              }}
              className={cn(
                'focus-ring shrink-0 rounded-lg px-4 py-2.5 text-sm font-bold leading-5 sm:px-6',
                activeTab === tab.key
                  ? 'bg-white text-ink-900 shadow-sm'
                  : 'text-ink-700 hover:bg-white/60 hover:text-ink-900',
              )}
            >
              {tab.label}
            </button>
          ))}
      </div>

      {activeTab === 'posts' && (
        <>
          <BlogSummaryCards summary={postsQuery.data?.summary} copy={copy} locale={activeLocale} />

          <BlogFilters
            copy={copy}
            filters={filters}
            options={optionsQuery.data}
            onChange={(nextFilters) => {
              setFilters(nextFilters);
              setSelectedPostUuid(null);
              setFormMode(null);
            }}
          />

          <div className="grid min-w-0 gap-6 2xl:grid-cols-[minmax(0,1.38fr)_minmax(420px,0.62fr)]">
            <DashboardPanel
              title={copy.table.title}
              description={copy.table.description}
              className="min-w-0"
              action={
                pagination ? (
                  <PaginationControls
                    copy={copy}
                    pageLabel={pageLabel}
                    canPrevious={Boolean(postsQuery.data?.links.prev)}
                    canNext={Boolean(postsQuery.data?.links.next)}
                    onPrevious={() =>
                      setFilters((current) => ({
                        ...current,
                        page: Math.max((current.page ?? 1) - 1, 1),
                      }))
                    }
                    onNext={() =>
                      setFilters((current) => ({ ...current, page: (current.page ?? 1) + 1 }))
                    }
                  />
                ) : null
              }
              bodyClassName="p-4"
            >
              {postsQuery.isError ? (
                <div className="rounded-md border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-700">
                  {errorMessage(postsQuery.error, copy.table.empty)}
                </div>
              ) : (
                <BlogRecords
                  copy={copy}
                  locale={activeLocale}
                  posts={posts}
                  selectedUuid={selectedPostUuid}
                  isLoading={postsQuery.isLoading}
                  canUpdate={canUpdate}
                  onOpen={(uuid) => {
                    setFormMode(null);
                    setPanelError(null);
                    setSelectedPostUuid(uuid);
                  }}
                  onEdit={(uuid) => openEditor('edit', uuid)}
                />
              )}
            </DashboardPanel>

            <BlogDetailPanel
              key={selectedPost?.uuid ?? 'none'}
              copy={copy}
              locale={activeLocale}
              post={selectedPost}
              isLoading={postQuery.isLoading}
              isWorking={isWorking}
              isDeleting={deletePost.isPending}
              canUpdate={canUpdate}
              canPublish={canPublish}
              canDelete={canDelete}
              error={panelError}
              onClose={() => setSelectedPostUuid(null)}
              onEdit={() => openEditor('edit', selectedPost?.uuid ?? null)}
              onTransition={(status) =>
                selectedPost ? handleTransition(selectedPost.uuid, status) : Promise.resolve()
              }
              onDelete={handleDelete}
            />
          </div>
        </>
      )}

      {activeTab === 'moderation' && (
        <ModerationQueue
          copy={copy}
          posts={moderationQuery.data?.data ?? []}
          error={
            panelError ??
            (moderationQuery.isError
              ? errorMessage(moderationQuery.error, copy.errors.status)
              : null)
          }
          isLoading={moderationQuery.isLoading}
          isWorking={isWorking}
          canPublish={canPublish}
          onOpen={(uuid) => {
            setActiveTab('posts');
            setPanelError(null);
            setSelectedPostUuid(uuid);
            setFormMode(null);
          }}
          onApprove={(uuid) => handleTransition(uuid, 'published')}
          onReject={(uuid) => handleTransition(uuid, 'draft')}
        />
      )}

      {(activeTab === 'categories' || activeTab === 'tags') && (
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <DashboardPanel
            title={activeTab === 'categories' ? copy.taxonomy.categories : copy.taxonomy.tags}
            className="min-w-0"
            bodyClassName="space-y-4 p-4"
          >
            {taxonomyError && !taxonomyFormMode ? (
              <div
                role="alert"
                className="rounded-md border border-red-100 bg-red-50 p-3 text-sm font-bold text-red-700"
              >
                {taxonomyError}
              </div>
            ) : null}
            <TaxonomyRecords
              labels={{
                name: copy.taxonomy.name,
                slug: copy.taxonomy.slug,
                actions: copy.taxonomy.actions,
                edit: copy.edit,
                delete: copy.detail.delete,
                empty:
                  activeTab === 'categories'
                    ? copy.taxonomy.emptyCategories
                    : copy.taxonomy.emptyTags,
              }}
              items={taxonomyItems}
              selectedUuid={selectedTaxonomyUuid}
              canUpdate={activeTab === 'categories' ? canManageCategories : canManageTags}
              onEdit={(uuid) => {
                setTaxonomyError(null);
                setSelectedTaxonomyUuid(uuid);
                setTaxonomyFormMode('edit');
              }}
              onDelete={handleDeleteTaxonomy}
            />
          </DashboardPanel>

          <DashboardPanel title={copy.taxonomy.details} className="min-w-0" bodyClassName="p-4">
            {selectedTaxonomyItem ? (
              <div className="space-y-3">
                <Info label={copy.taxonomy.name} value={selectedTaxonomyItem.label} />
                <Info
                  label={copy.taxonomy.englishSlug}
                  value={selectedTaxonomyItem.slug.en || '-'}
                />
                <Info
                  label={copy.taxonomy.frenchSlug}
                  value={selectedTaxonomyItem.slug.fr || '-'}
                />
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-ink-200 bg-ink-50 p-4">
                <p className="text-sm font-black text-ink-900">{copy.taxonomy.noSelectionTitle}</p>
                <p className="mt-2 text-sm leading-6 text-ink-500">
                  {copy.taxonomy.noSelectionBody}
                </p>
              </div>
            )}
          </DashboardPanel>
        </div>
      )}

      <DashboardFormModal
        isOpen={Boolean(formMode)}
        title={formMode === 'create' ? copy.form.titleCreate : copy.form.titleEdit}
        description={copy.form.description}
        size="xl"
        closeLabel={copy.cancel}
        onClose={closeEditor}
      >
        {formMode === 'edit' && postQuery.isLoading ? (
          <p className="text-sm font-bold text-ink-500">{copy.detail.loading}</p>
        ) : formMode ? (
          <BlogEditorPanel
            key={formMode === 'edit' ? (selectedPost?.uuid ?? 'edit') : 'create'}
            copy={copy}
            mode={formMode}
            post={formMode === 'edit' ? selectedPost : null}
            options={optionsQuery.data}
            isWorking={isWorking}
            error={mutationError}
            canPublish={canPublish}
            canChangeLink={canChangeLink}
            surface="plain"
            onClose={closeEditor}
            onSubmit={formMode === 'create' ? handleCreate : handleUpdate}
            onDirtyChange={handleEditorDirty}
          />
        ) : null}
      </DashboardFormModal>

      <DashboardFormModal
        isOpen={Boolean(taxonomyFormMode)}
        title={taxonomyHeading(copy, taxonomyKind, taxonomyFormMode ?? 'create')}
        size="md"
        closeLabel={copy.cancel}
        onClose={() => setTaxonomyFormMode(null)}
      >
        <TaxonomyEditorPanel
          copy={copy}
          kind={taxonomyKind}
          mode={taxonomyFormMode ?? 'create'}
          item={taxonomyFormMode === 'edit' ? selectedTaxonomyItem : null}
          isWorking={isTaxonomyWorking}
          error={taxonomyError}
          surface="plain"
          onClose={() => setTaxonomyFormMode(null)}
          onSubmit={handleSaveTaxonomy}
        />
      </DashboardFormModal>
    </section>
  );
}

function HeaderButton({
  children,
  icon,
  onClick,
}: {
  children: string;
  icon?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-foundation-600 px-4 text-sm font-bold text-white transition hover:bg-foundation-900"
    >
      {icon ? <FilePlus2 className="h-4 w-4" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-ink-100 bg-white p-3">
      <p className="text-xs font-black uppercase text-ink-400">{label}</p>
      <p className="mt-1 wrap-break-word text-sm font-black text-ink-900">{value}</p>
    </div>
  );
}

function PaginationControls({
  copy,
  pageLabel,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
}: {
  copy: BlogCopy;
  pageLabel: string;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={!canPrevious}
        onClick={onPrevious}
        className="focus-ring min-h-10 rounded-md border border-ink-200 px-3 text-sm font-bold text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {copy.table.previous}
      </button>
      <span className="min-h-10 rounded-md bg-ink-50 px-3 py-2 text-sm font-bold text-ink-700">
        {pageLabel}
      </span>
      <button
        type="button"
        disabled={!canNext}
        onClick={onNext}
        className="focus-ring min-h-10 rounded-md border border-ink-200 px-3 text-sm font-bold text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {copy.table.next}
      </button>
    </div>
  );
}
