import { Archive, CalendarClock, ExternalLink, Send, Sparkles, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArticleContent } from '../../../components/blog/ArticleContent';
import { DashboardPanel } from '../../../components/staff/DashboardPanel';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import type { BlogPostRecord } from '../../../lib/api';
import type { Locale } from '../../../lib/i18n';
import { fillBlogCopy, type BlogCopy } from '../blogContent';

interface BlogDetailPanelProps {
  copy: BlogCopy;
  locale: Locale;
  post: BlogPostRecord | null;
  isLoading: boolean;
  isWorking: boolean;
  isDeleting: boolean;
  canUpdate: boolean;
  canPublish: boolean;
  canDelete: boolean;
  error?: string | null;
  onEdit: () => void;
  onTransition: (status: string) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

export function BlogDetailPanel({
  copy,
  locale,
  post,
  isLoading,
  isWorking,
  isDeleting,
  canUpdate,
  canPublish,
  canDelete,
  error,
  onEdit,
  onTransition,
  onDelete,
  onClose,
}: BlogDetailPanelProps) {
  const [confirmingDeleteFor, setConfirmingDeleteFor] = useState<string | null>(null);
  const confirmingDelete = Boolean(post && confirmingDeleteFor === post.uuid);

  return (
    <DashboardPanel
      title={copy.detail.title}
      action={
        post ? (
          <button
            type="button"
            onClick={onClose}
            className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md border border-ink-200 px-3 text-sm font-bold text-ink-700 transition hover:bg-ink-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            {copy.detail.close}
          </button>
        ) : null
      }
      className="min-w-0"
      bodyClassName="min-w-0"
    >
      {isLoading ? (
        <p className="text-sm font-bold text-ink-500">{copy.detail.loading}</p>
      ) : !post ? (
        <div className="rounded-md border border-dashed border-ink-200 bg-ink-50 p-5">
          <h3 className="text-base font-black text-ink-900">{copy.detail.emptyTitle}</h3>
          <p className="mt-2 text-sm leading-6 text-ink-500">{copy.detail.emptyBody}</p>
        </div>
      ) : (
        <div className="space-y-5">
          {error ? (
            <div
              role="alert"
              className="rounded-md border border-red-100 bg-red-50 p-3 text-sm font-bold text-red-700"
            >
              {error}
            </div>
          ) : null}

          <div className="rounded-md bg-foundation-950 p-5 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={copy.statuses[post.status] ?? post.status_label ?? post.status}
                tone={
                  post.status === 'published'
                    ? 'success'
                    : post.status === 'review'
                      ? 'warning'
                      : 'info'
                }
              />
              {post.is_scheduled ? (
                <span className="inline-flex min-h-7 items-center gap-1 rounded-md bg-violet-100 px-2.5 text-xs font-black text-violet-900">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  {fillBlogCopy(copy.detail.scheduledFor, {
                    date: formatDateTime(post.published_at, locale),
                  })}
                </span>
              ) : null}
              {post.is_featured ? (
                <span className="inline-flex min-h-7 items-center gap-1 rounded-md bg-white/10 px-2.5 text-xs font-black uppercase text-white">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {copy.detail.featured}
                </span>
              ) : null}
            </div>
            <p className="mt-3 text-xs font-black uppercase text-white/50">{post.reference}</p>
            <h3 className="mt-2 text-2xl font-black leading-tight">{post.current_title}</h3>
            {post.current_excerpt ? (
              <p className="mt-3 text-sm leading-7 text-white/75">{post.current_excerpt}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Info label={copy.table.category} value={post.category?.label ?? '-'} />
            <Info label={copy.table.author} value={post.author?.name ?? '-'} />
            <Info
              label={copy.detail.readingTime}
              value={fillBlogCopy(copy.detail.minutes, { minutes: post.reading_minutes })}
            />
            <Info label={copy.table.published} value={formatDate(post.published_at, locale)} />
          </div>

          <section className="rounded-md border border-ink-100 bg-white p-4">
            <h4 className="text-sm font-black uppercase text-ink-500">{copy.detail.preview}</h4>
            <div className="mt-3 max-h-96 overflow-y-auto pr-2">
              <ArticleContent
                body={post.current_body ?? ''}
                media={post.current_media ?? []}
                size="compact"
                videoLabel={copy.form.media}
              />
            </div>
          </section>

          <section className="rounded-md border border-ink-100 bg-ink-50 p-4">
            <h4 className="text-sm font-black uppercase text-ink-500">{copy.detail.tags}</h4>
            <div className="mt-3 flex flex-wrap gap-2">
              {post.tags?.length ? (
                post.tags.map((tag) => (
                  <span
                    key={tag.uuid}
                    className="rounded-md bg-white px-3 py-1 text-xs font-bold text-ink-700 shadow-xs"
                  >
                    {tag.label}
                  </span>
                ))
              ) : (
                <span className="text-sm font-semibold text-ink-500">{copy.detail.noTags}</span>
              )}
            </div>
          </section>

          {post.earlier_links?.length ? (
            <section className="rounded-md border border-ink-100 bg-white p-4">
              <h4 className="text-sm font-black uppercase text-ink-500">
                {copy.detail.earlierLinks}
              </h4>
              <p className="mt-1 text-xs font-semibold text-ink-500">
                {copy.detail.earlierLinksHint}
              </p>
              <ul className="mt-3 space-y-1 text-sm font-semibold text-ink-700">
                {post.earlier_links.map((link) => (
                  <li key={`${link.locale}-${link.slug}`} className="break-all">
                    /{link.locale}/blog/{link.slug}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {confirmingDelete ? (
            <div
              role="alertdialog"
              aria-labelledby="blog-delete-title"
              className="rounded-md border border-red-200 bg-red-50 p-4"
            >
              <p id="blog-delete-title" className="text-sm font-black text-red-900">
                {copy.detail.deleteTitle}
              </p>
              <p className="mt-1 text-sm leading-6 text-red-800">{copy.detail.deleteBody}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={async () => {
                    await onDelete();
                    setConfirmingDeleteFor(null);
                  }}
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-red-600 px-4 text-sm font-black text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {isDeleting ? copy.detail.deleting : copy.detail.deleteConfirm}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setConfirmingDeleteFor(null)}
                  className="focus-ring inline-flex min-h-11 items-center rounded-md border border-red-200 bg-white px-4 text-sm font-black text-red-800 transition hover:bg-red-100"
                >
                  {copy.cancel}
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {post.is_live ? (
              <Link
                to={`/${locale}/blog/${post.current_slug}`}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ink-200 px-4 text-sm font-black text-ink-700 transition hover:bg-ink-50"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                {copy.detail.publicPage}
              </Link>
            ) : null}
            {canUpdate ? (
              <button
                type="button"
                onClick={onEdit}
                className="focus-ring inline-flex min-h-11 items-center rounded-md border border-ink-200 px-4 text-sm font-black text-ink-700 transition hover:bg-ink-50"
              >
                {copy.edit}
              </button>
            ) : null}
            {canPublish && post.status !== 'published' ? (
              <button
                type="button"
                disabled={isWorking}
                onClick={() => onTransition('published')}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-foundation-600 px-4 text-sm font-black text-white transition hover:bg-foundation-900 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {copy.publish}
              </button>
            ) : null}
            {canPublish && post.status === 'draft' ? (
              <button
                type="button"
                disabled={isWorking}
                onClick={() => onTransition('review')}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-amber-500 px-4 text-sm font-black text-white transition hover:bg-amber-600 disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {copy.sendToReview}
              </button>
            ) : null}
            {canPublish && post.status !== 'archived' ? (
              <button
                type="button"
                disabled={isWorking}
                onClick={() => onTransition('archived')}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ink-200 px-4 text-sm font-black text-ink-700 transition hover:bg-ink-50 disabled:opacity-50"
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
                {copy.archive}
              </button>
            ) : null}
            {canDelete && !confirmingDelete ? (
              <button
                type="button"
                disabled={isWorking || isDeleting}
                onClick={() => setConfirmingDeleteFor(post.uuid)}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-red-200 px-4 text-sm font-black text-red-700 transition hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {copy.detail.delete}
              </button>
            ) : null}
          </div>
        </div>
      )}
    </DashboardPanel>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-ink-100 bg-white p-3">
      <p className="text-xs font-black uppercase text-ink-400">{label}</p>
      <p className="mt-1 text-sm font-black text-ink-900">{value}</p>
    </div>
  );
}

function formatDate(value: string | null | undefined, locale: Locale): string {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

function formatDateTime(value: string | null | undefined, locale: Locale): string {
  if (!value) {
    return '-';
  }

  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}
