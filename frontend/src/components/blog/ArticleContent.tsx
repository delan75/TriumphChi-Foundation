import { useMemo, type ReactNode } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Link } from 'react-router-dom';
import { cn } from '../ui/cn';
import { splitArticleBody } from './articleMarkdown';

export interface ArticleMediaItem {
  key?: string | null;
  type?: 'image' | 'video';
  url: string;
  title?: string | null;
  alt?: string | null;
  caption?: string | null;
  credit?: string | null;
  layout?: 'full' | 'inset' | 'side';
}

interface ArticleContentProps {
  body: string;
  media?: ArticleMediaItem[];
  /** `compact` is for previews in staff panels. */
  size?: 'article' | 'compact';
  videoLabel: string;
  className?: string;
}

/**
 * Renders article Markdown safely: raw HTML is shown as text, never run, and
 * link targets are limited to safe protocols by react-markdown.
 */
export function ArticleContent({
  body,
  media = [],
  size = 'article',
  videoLabel,
  className,
}: ArticleContentProps) {
  const blocks = useMemo(() => splitArticleBody(body), [body]);
  const mediaByKey = useMemo(
    () => new Map(media.filter((item) => item.key).map((item) => [item.key as string, item])),
    [media],
  );
  const components = size === 'compact' ? compactComponents : articleComponents;

  return (
    <div className={cn('flow-root min-w-0', className)} data-article-content>
      {blocks.map((block, index) => {
        if (block.type === 'media') {
          const item = mediaByKey.get(block.key);

          return item ? (
            <ArticleMediaFigure
              key={`media-${block.key}-${index}`}
              media={item}
              size={size}
              videoLabel={videoLabel}
            />
          ) : null;
        }

        return (
          <Markdown
            key={`text-${index}`}
            remarkPlugins={[remarkGfm, remarkHtmlAsText]}
            components={components}
          >
            {block.text}
          </Markdown>
        );
      })}
    </div>
  );
}

interface MarkdownNode {
  type: string;
  value?: string;
  children?: MarkdownNode[];
}

// Parents whose children are blocks; anywhere else, raw HTML sits inside a line of text.
const BLOCK_PARENTS = new Set(['root', 'blockquote', 'listItem', 'footnoteDefinition']);

/**
 * Shows raw HTML written in the text as plain text. A line such as <script> becomes
 * an ordinary paragraph that reads exactly as typed, styled like the rest.
 */
function remarkHtmlAsText() {
  const walk = (node: MarkdownNode) => {
    if (!node.children) {
      return;
    }

    node.children = node.children.map((child) => {
      if (child.type !== 'html') {
        walk(child);
        return child;
      }

      const text: MarkdownNode = { type: 'text', value: child.value ?? '' };

      return BLOCK_PARENTS.has(node.type) ? { type: 'paragraph', children: [text] } : text;
    });
  };

  return (tree: MarkdownNode) => walk(tree);
}

export function ArticleMediaFigure({
  media,
  size = 'article',
  videoLabel,
}: {
  media: ArticleMediaItem;
  size?: 'article' | 'compact';
  videoLabel: string;
}) {
  const layout = media.layout ?? 'full';

  return (
    <figure
      data-media-layout={layout}
      className={cn(
        'my-8 overflow-hidden rounded-md border border-ink-100 bg-ink-50',
        size === 'compact' ? 'my-4' : '',
        layout === 'inset' ? 'mx-auto max-w-2xl' : '',
        layout === 'side' ? 'sm:float-right sm:mb-5 sm:ml-6 sm:mt-1 sm:w-[46%]' : '',
      )}
    >
      {media.type === 'video' ? (
        // Portrait and landscape videos keep their own shape: no cropping.
        <video
          src={media.url}
          className="mx-auto block h-auto max-h-[80vh] w-auto max-w-full bg-ink-950"
          controls
          playsInline
          preload="metadata"
          aria-label={media.alt || media.title || videoLabel}
        />
      ) : (
        <img
          src={media.url}
          alt={media.alt || media.title || ''}
          className="mx-auto block h-auto max-h-[80vh] w-auto max-w-full"
          loading="lazy"
          decoding="async"
        />
      )}
      {media.caption || media.credit ? (
        <figcaption className="border-t border-ink-100 bg-white px-4 py-3 text-sm leading-6 text-ink-600">
          {media.caption ? <span>{media.caption}</span> : null}
          {media.credit ? (
            <span className="font-bold text-ink-400">
              {media.caption ? ' ' : ''}
              {media.credit}
            </span>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

function ArticleLink({ href, children }: { href?: string; children?: ReactNode }) {
  const className =
    'font-bold text-foundation-700 underline decoration-foundation-300 underline-offset-4 transition hover:text-foundation-900';

  if (href && href.startsWith('/') && !href.startsWith('//')) {
    return (
      <Link to={href} className={className}>
        {children}
      </Link>
    );
  }

  const external = Boolean(href && /^https?:\/\//i.test(href));

  return (
    <a
      href={href}
      className={className}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {children}
    </a>
  );
}

function buildComponents(size: 'article' | 'compact'): Components {
  const article = size === 'article';
  const text = article ? 'text-lg leading-8' : 'text-sm leading-7';

  return {
    // The page title is the only h1; headings in the text start at h2.
    h1: ({ children }) => (
      <h2
        className={cn(
          'font-black leading-tight text-ink-900',
          article ? 'mb-4 mt-10 text-2xl sm:text-3xl' : 'mb-2 mt-5 text-lg',
        )}
      >
        {children}
      </h2>
    ),
    h2: ({ children }) => (
      <h2
        className={cn(
          'font-black leading-tight text-ink-900',
          article ? 'mb-4 mt-10 text-2xl sm:text-3xl' : 'mb-2 mt-5 text-lg',
        )}
      >
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3
        className={cn(
          'font-black leading-snug text-ink-900',
          article ? 'mb-3 mt-8 text-xl sm:text-2xl' : 'mb-2 mt-4 text-base',
        )}
      >
        {children}
      </h3>
    ),
    h4: ({ children }) => (
      <h4
        className={cn(
          'font-black text-ink-900',
          article ? 'mb-2 mt-6 text-lg' : 'mb-1 mt-3 text-sm',
        )}
      >
        {children}
      </h4>
    ),
    h5: ({ children }) => (
      <h4
        className={cn(
          'font-black text-ink-900',
          article ? 'mb-2 mt-6 text-lg' : 'mb-1 mt-3 text-sm',
        )}
      >
        {children}
      </h4>
    ),
    h6: ({ children }) => (
      <h4
        className={cn(
          'font-black text-ink-900',
          article ? 'mb-2 mt-6 text-lg' : 'mb-1 mt-3 text-sm',
        )}
      >
        {children}
      </h4>
    ),
    p: ({ children }) => <p className={cn('mb-5 text-ink-700', text)}>{children}</p>,
    a: ({ href, children }) => <ArticleLink href={href}>{children}</ArticleLink>,
    strong: ({ children }) => <strong className="font-black text-ink-900">{children}</strong>,
    em: ({ children }) => <em className="italic">{children}</em>,
    del: ({ children }) => <del className="text-ink-500">{children}</del>,
    ul: ({ children }) => (
      <ul
        className={cn(
          'mb-5 list-disc space-y-2 pl-6 text-ink-700 marker:text-foundation-600',
          text,
        )}
      >
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol
        className={cn(
          'mb-5 list-decimal space-y-2 pl-6 text-ink-700 marker:font-bold marker:text-foundation-700',
          text,
        )}
      >
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="pl-1 [&>p]:mb-2">{children}</li>,
    blockquote: ({ children }) => (
      <blockquote
        className={cn(
          'my-6 border-l-4 border-foundation-500 bg-foundation-50 px-5 py-4 italic text-ink-700 [&>p:last-child]:mb-0',
          text,
        )}
      >
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-10 border-ink-100" />,
    code: ({ children, className }) => (
      <code
        className={cn(
          className
            ? 'font-mono text-sm'
            : 'rounded-sm bg-ink-50 px-1.5 py-0.5 font-mono text-[0.9em] text-ink-800',
        )}
      >
        {children}
      </code>
    ),
    pre: ({ children }) => (
      <pre className="my-6 overflow-x-auto rounded-md bg-ink-950 p-4 text-sm leading-6 text-white">
        {children}
      </pre>
    ),
    table: ({ children }) => (
      <div className="my-6 overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm text-ink-700">
          {children}
        </table>
      </div>
    ),
    th: ({ children }) => (
      <th className="border-b-2 border-ink-200 px-3 py-2 font-black text-ink-900">{children}</th>
    ),
    td: ({ children }) => (
      <td className="border-b border-ink-100 px-3 py-2 align-top">{children}</td>
    ),
    img: ({ src, alt }) => (
      <img
        src={typeof src === 'string' ? src : undefined}
        alt={alt ?? ''}
        className="my-6 inline-block h-auto max-h-[80vh] max-w-full rounded-md"
        loading="lazy"
        decoding="async"
      />
    ),
  };
}

const articleComponents = buildComponents('article');
const compactComponents = buildComponents('compact');
