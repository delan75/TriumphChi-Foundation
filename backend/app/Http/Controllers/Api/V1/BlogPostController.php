<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ListBlogPostRequest;
use App\Http\Requests\StoreBlogPostRequest;
use App\Http\Requests\TransitionBlogPostStatusRequest;
use App\Http\Resources\BlogCategoryResource;
use App\Http\Resources\BlogPostResource;
use App\Http\Resources\BlogTagResource;
use App\Models\BlogCategory;
use App\Models\BlogPost;
use App\Models\BlogPostRedirect;
use App\Models\BlogTag;
use App\Support\Blog\BlogMarkdown;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BlogPostController extends Controller
{
    public const PUBLIC_MAX_PAGE_SIZE = 24;

    public const SITEMAP_LIMIT = 5000;

    private const LOCALES = ['en', 'fr'];

    public function publicIndex(Request $request)
    {
        $validated = $request->validate([
            'category' => ['nullable', 'string', 'max:80'],
            'tag' => ['nullable', 'string', 'max:80'],
            'search' => ['nullable', 'string', 'max:120'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:'.self::PUBLIC_MAX_PAGE_SIZE],
        ]);
        $locale = $this->locale();
        $query = $this->basePublicQuery($locale)
            ->when(filled($validated['category'] ?? null), fn ($query) => $query->whereHas(
                'category',
                fn ($category) => $category->where("slug->{$locale}", $validated['category']),
            ))
            ->when(filled($validated['tag'] ?? null), fn ($query) => $query->whereHas(
                'tags',
                fn ($tag) => $tag->where("slug->{$locale}", $validated['tag']),
            ))
            ->when(filled($validated['search'] ?? null), function ($query) use ($locale, $validated) {
                $search = '%'.trim($validated['search']).'%';
                $query->where(function ($inner) use ($locale, $search) {
                    $inner
                        ->where("title->{$locale}", 'like', $search)
                        ->orWhere("excerpt->{$locale}", 'like', $search)
                        ->orWhere('title->en', 'like', $search)
                        ->orWhere('excerpt->en', 'like', $search);
                });
            });

        return $this->paginated(
            $query->paginate((int) ($validated['per_page'] ?? 9))->withQueryString(),
            __('api.blog.public_posts_retrieved'),
            BlogPostResource::class,
        );
    }

    public function publicShow(Request $request, string $slug)
    {
        $locale = $this->locale();
        $post = $this->basePublicQuery($locale)
            ->where(function ($query) use ($locale, $slug) {
                $query
                    ->where("slug->{$locale}", $slug)
                    ->orWhere('slug->en', $slug);
            })
            ->first() ?? $this->postFromEarlierLink($slug, $locale);

        if (! $post) {
            return $this->notFound(__('api.blog.post_not_found'));
        }

        return $this->success(
            BlogPostResource::make($post)->resolve(),
            __('api.blog.public_post_retrieved'),
        );
    }

    public function publicOptions(Request $request)
    {
        return $this->success([
            'categories' => BlogCategoryResource::collection(
                BlogCategory::query()->where('is_active', true)->withCount(['posts' => fn ($query) => $query->published()])->orderBy('sort_order')->get(),
            )->resolve(),
            'tags' => BlogTagResource::collection(
                BlogTag::query()->where('is_active', true)->withCount(['posts' => fn ($query) => $query->published()])->orderBy('created_at')->get(),
            )->resolve(),
        ], __('api.blog.options_retrieved'));
    }

    /**
     * Published articles for the site's sitemap and link previews.
     */
    public function publicSitemap()
    {
        $posts = BlogPost::query()
            ->published()
            ->orderByDesc('published_at')
            ->limit(self::SITEMAP_LIMIT)
            ->get(['id', 'title', 'slug', 'published_at', 'updated_at'])
            ->map(fn (BlogPost $post) => [
                'locales' => collect(self::LOCALES)
                    ->filter(fn (string $locale) => filled($post->title[$locale] ?? null) && filled($post->slug[$locale] ?? null))
                    ->values()
                    ->all(),
                'slug' => collect(self::LOCALES)->mapWithKeys(fn (string $locale) => [$locale => $post->slug[$locale] ?? null])->all(),
                'published_at' => $post->published_at?->toIso8601String(),
                'updated_at' => $post->updated_at?->toIso8601String(),
            ])
            ->values();

        return $this->success(['posts' => $posts], __('api.blog.sitemap_retrieved'));
    }

    public function index(ListBlogPostRequest $request)
    {
        $locale = $this->locale();
        $query = BlogPost::query()
            ->with(['category', 'tags', 'author', 'publisher'])
            ->withCount(['tags'])
            ->when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->when($request->boolean('featured'), fn ($query) => $query->where('is_featured', true))
            ->when($request->filled('search'), function ($query) use ($request, $locale) {
                $search = '%'.$request->string('search')->toString().'%';
                $query->where(function ($inner) use ($search, $locale) {
                    $inner
                        ->where('reference', 'like', $search)
                        ->orWhere("title->{$locale}", 'like', $search)
                        ->orWhere("excerpt->{$locale}", 'like', $search)
                        ->orWhere('title->en', 'like', $search)
                        ->orWhere('excerpt->en', 'like', $search);
                });
            });

        $sort = $request->string('sort', 'created_at')->toString();
        $direction = $request->string('direction', 'desc')->toString();

        if ($sort === 'title') {
            $query->orderBy("title->{$locale}", $direction);
        } else {
            $query->orderBy($sort, $direction);
        }

        $paginator = $query->paginate($request->integer('per_page', 12));
        $response = $this->paginated($paginator, __('api.blog.posts_retrieved'), BlogPostResource::class);
        $payload = $response->getData(true);
        $payload['summary'] = $this->summary();

        return response()->json($payload);
    }

    public function options()
    {
        return $this->success([
            'categories' => BlogCategoryResource::collection(BlogCategory::query()->withCount('posts')->orderBy('sort_order')->get())->resolve(),
            'tags' => BlogTagResource::collection(BlogTag::query()->withCount('posts')->orderBy('created_at')->get())->resolve(),
            'statuses' => collect(['draft', 'review', 'published', 'archived'])->map(fn (string $status) => [
                'value' => $status,
                'label' => __('labels.blog_post_statuses.'.$status),
            ])->values(),
        ], __('api.blog.options_retrieved'));
    }

    public function store(StoreBlogPostRequest $request)
    {
        if ($request->input('status') === BlogPost::STATUS_PUBLISHED && ! $request->user()?->can('blog_posts.publish')) {
            return $this->forbidden(__('api.blog.publish_forbidden'));
        }

        $post = DB::transaction(function () use ($request) {
            $payload = $this->preparePostPayload($request->validated(), userId: $request->user()->id);
            $tagIds = $payload['tag_ids'] ?? [];
            unset($payload['tag_ids']);

            $post = BlogPost::create($payload);
            $post->tags()->sync($tagIds);

            return $post->load(['category', 'tags', 'author', 'publisher', 'redirects']);
        });

        return $this->created(
            BlogPostResource::make($post)->resolve(),
            __('api.blog.post_created'),
        );
    }

    public function show(BlogPost $blogPost)
    {
        return $this->success(
            BlogPostResource::make($blogPost->load(['category', 'tags', 'author', 'publisher', 'redirects']))->resolve(),
            __('api.blog.post_retrieved'),
        );
    }

    public function update(StoreBlogPostRequest $request, BlogPost $blogPost)
    {
        if ($request->input('status') === BlogPost::STATUS_PUBLISHED && ! $request->user()?->can('blog_posts.publish')) {
            return $this->forbidden(__('api.blog.publish_forbidden'));
        }

        $payload = $this->preparePostPayload($request->validated(), $blogPost, $request->user()->id);
        $linkChanges = $blogPost->linkHasBeenPublic() ? $this->linkChanges($blogPost, $payload['slug']) : [];

        if ($linkChanges !== []) {
            if (! $request->user()->can('blog_posts.change_link')) {
                return $this->forbidden(__('api.blog.link_change_forbidden'));
            }

            if (! $request->boolean('confirm_link_change')) {
                return $this->validationError(
                    ['slug' => [__('api.blog.link_change_unconfirmed')]],
                    __('api.blog.link_change_unconfirmed'),
                );
            }
        }

        $blogPost = DB::transaction(function () use ($request, $blogPost, $payload, $linkChanges) {
            $tagIds = $payload['tag_ids'] ?? null;
            unset($payload['tag_ids']);

            $blogPost->update($payload);

            if (is_array($tagIds)) {
                $blogPost->tags()->sync($tagIds);
            }

            $this->keepEarlierLinks($blogPost, $linkChanges, $request->user()->id);

            return $blogPost->refresh()->load(['category', 'tags', 'author', 'publisher', 'redirects']);
        });

        return $this->updated(
            BlogPostResource::make($blogPost)->resolve(),
            __('api.blog.post_updated'),
        );
    }

    public function transition(TransitionBlogPostStatusRequest $request, BlogPost $blogPost)
    {
        $status = $request->string('status')->toString();
        $publishing = $status === BlogPost::STATUS_PUBLISHED;

        $blogPost->forceFill([
            'status' => $status,
            'published_by' => $publishing ? ($blogPost->published_by ?? $request->user()->id) : $blogPost->published_by,
            'published_at' => $publishing ? ($blogPost->published_at ?? now()) : $blogPost->published_at,
            'archived_at' => $status === BlogPost::STATUS_ARCHIVED ? now() : null,
        ])->save();

        return $this->updated(
            BlogPostResource::make($blogPost->refresh()->load(['category', 'tags', 'author', 'publisher', 'redirects']))->resolve(),
            __('api.blog.post_status_updated'),
        );
    }

    public function destroy(BlogPost $blogPost)
    {
        $blogPost->delete();

        return $this->deleted(__('api.blog.post_deleted'));
    }

    private function basePublicQuery(string $locale)
    {
        return BlogPost::query()
            ->published()
            ->with(['category', 'tags', 'author'])
            ->orderByDesc('is_featured')
            ->orderByDesc('published_at')
            ->whereNotNull("title->{$locale}");
    }

    private function postFromEarlierLink(string $slug, string $locale): ?BlogPost
    {
        $redirect = BlogPostRedirect::query()
            ->where('slug', $slug)
            ->whereIn('locale', array_unique([$locale, 'en']))
            ->get()
            ->sortByDesc(fn (BlogPostRedirect $redirect) => $redirect->locale === $locale)
            ->first();

        return $redirect
            ? $this->basePublicQuery($locale)->whereKey($redirect->blog_post_id)->first()
            : null;
    }

    private function preparePostPayload(array $payload, ?BlogPost $post = null, ?int $userId = null): array
    {
        $media = $payload['media'] ?? ($post?->metadata['media'] ?? []);
        $requestedPublishAt = $payload['published_at'] ?? null;
        unset($payload['media'], $payload['published_at'], $payload['confirm_link_change']);

        $readingTime = $this->readingTime($payload['body']);
        $payload['slug'] = $this->localizedSlugs($payload['slug'] ?? [], $payload['title'], $post);
        $payload['reading_time'] = $readingTime;
        $payload['reading_minutes'] = $readingTime['en'];
        $payload['author_id'] = $post?->author_id ?? $userId;
        $payload['status'] = $payload['status'] ?? $post?->status ?? BlogPost::STATUS_DRAFT;
        $payload['is_featured'] = $payload['is_featured'] ?? false;
        $payload['featured_image_alt'] = $this->withAltFallback(
            $payload['featured_image_alt'] ?? [],
            $payload['title'] ?? ($post?->title ?? []),
            $payload['featured_image_path'] ?? $post?->featured_image_path,
        );
        $payload['metadata'] = array_merge($post?->metadata ?? [], [
            'media' => $this->normalizeMedia($media, $payload['title'] ?? ($post?->title ?? [])),
        ]);

        if ($payload['status'] === BlogPost::STATUS_PUBLISHED) {
            // Who published first stays on record; later edits do not replace it.
            $payload['published_by'] = $post?->published_by ?? $userId;
            $payload['published_at'] = $requestedPublishAt ?? $post?->published_at ?? now();
            $payload['archived_at'] = null;
        }

        if ($payload['status'] === BlogPost::STATUS_ARCHIVED) {
            $payload['archived_at'] = $post?->archived_at ?? now();
        }

        return $payload;
    }

    /**
     * @return array{en: int, fr: int|null}
     */
    private function readingTime(array $body): array
    {
        return [
            'en' => BlogMarkdown::readingMinutes($body['en'] ?? ''),
            'fr' => filled($body['fr'] ?? null) ? BlogMarkdown::readingMinutes($body['fr']) : null,
        ];
    }

    private function normalizeMedia(array $items, array $postTitle): array
    {
        // Validated arrays are rebuilt rule by rule, which can reorder items
        // whose fields differ; the request's indexes keep the writer's order.
        return collect($items)
            ->sortKeys()
            ->filter(fn ($item) => is_array($item) && filled($item['url'] ?? null))
            ->values()
            ->map(function (array $item, int $index) use ($postTitle) {
                $url = trim((string) ($item['url'] ?? ''));
                $title = $this->localizedText($item['title'] ?? []);
                $fallbackTitle = $this->titleFromPath($url) ?: $this->localizedText($postTitle);

                if (! filled($title['en'] ?? null)) {
                    $title['en'] = $fallbackTitle['en'] ?? null;
                }

                if (! filled($title['fr'] ?? null)) {
                    $title['fr'] = $fallbackTitle['fr'] ?? ($title['en'] ?? null);
                }

                $type = $item['type'] ?? 'image';
                $layout = $item['layout'] ?? 'full';

                return [
                    'key' => BlogMarkdown::isMediaKey($item['key'] ?? null) ? $item['key'] : (string) Str::uuid(),
                    'type' => in_array($type, ['image', 'video'], true) ? $type : 'image',
                    'url' => $url,
                    'title' => $title,
                    'alt' => $this->withAltFallback($item['alt'] ?? [], $title, $url),
                    'caption' => $this->localizedText($item['caption'] ?? []),
                    'credit' => filled($item['credit'] ?? null) ? trim((string) $item['credit']) : null,
                    'position' => $index,
                    'layout' => in_array($layout, ['full', 'inset', 'side'], true) ? $layout : 'full',
                ];
            })
            ->unique('key')
            ->values()
            ->all();
    }

    private function withAltFallback(array $alt, array $title, ?string $path = null): array
    {
        $alt = $this->localizedText($alt);
        $title = $this->localizedText($title);
        $pathTitle = $path ? $this->titleFromPath($path) : [];

        foreach (self::LOCALES as $locale) {
            if (! filled($alt[$locale] ?? null)) {
                $alt[$locale] = $title[$locale] ?? $pathTitle[$locale] ?? $title['en'] ?? $pathTitle['en'] ?? null;
            }
        }

        return $alt;
    }

    private function localizedText(array $value): array
    {
        return collect(self::LOCALES)->mapWithKeys(fn (string $locale) => [
            $locale => filled($value[$locale] ?? null) ? trim((string) $value[$locale]) : null,
        ])->all();
    }

    private function titleFromPath(string $path): array
    {
        $basename = pathinfo(parse_url($path, PHP_URL_PATH) ?: $path, PATHINFO_FILENAME);
        $title = Str::headline(str_replace(['-', '_'], ' ', $basename));

        return [
            'en' => $title ?: null,
            'fr' => $title ?: null,
        ];
    }

    /**
     * A new post takes its links from the requested slugs or its titles. An
     * existing post keeps its links unless a different one is asked for.
     */
    private function localizedSlugs(array $requested, array $titles, ?BlogPost $post = null): array
    {
        return collect(self::LOCALES)->mapWithKeys(function (string $locale) use ($requested, $titles, $post) {
            $current = $post?->slug[$locale] ?? null;
            $asked = filled($requested[$locale] ?? null) ? Str::slug((string) $requested[$locale]) : null;

            if (filled($current) && ($asked === null || $asked === '' || $asked === $current)) {
                return [$locale => $current];
            }

            $source = $asked ?: ($titles[$locale] ?? $titles['en'] ?? 'post');

            return [$locale => $this->availableSlug($locale, Str::slug((string) $source) ?: 'post', $post?->id)];
        })->all();
    }

    private function availableSlug(string $locale, string $base, ?int $postId): string
    {
        $candidate = Str::limit($base, 170, '');
        $suffix = 2;

        while ($this->slugTaken($locale, $candidate, $postId)) {
            $candidate = Str::limit($base, 170, '')."-{$suffix}";
            $suffix++;
        }

        return $candidate;
    }

    private function slugTaken(string $locale, string $slug, ?int $postId): bool
    {
        $usedByPost = BlogPost::query()
            ->when($postId, fn ($query) => $query->whereKeyNot($postId))
            ->where("slug->{$locale}", $slug)
            ->exists();

        if ($usedByPost) {
            return true;
        }

        // An earlier link of another post keeps redirecting there.
        return BlogPostRedirect::query()
            ->where('locale', $locale)
            ->where('slug', $slug)
            ->when($postId, fn ($query) => $query->where('blog_post_id', '!=', $postId))
            ->exists();
    }

    /**
     * @return array<string, array{from: string, to: string}>
     */
    private function linkChanges(BlogPost $post, array $slugs): array
    {
        return collect(self::LOCALES)
            ->filter(fn (string $locale) => filled($post->slug[$locale] ?? null) && ($slugs[$locale] ?? null) !== $post->slug[$locale])
            ->mapWithKeys(fn (string $locale) => [$locale => ['from' => $post->slug[$locale], 'to' => $slugs[$locale]]])
            ->all();
    }

    private function keepEarlierLinks(BlogPost $post, array $changes, int $userId): void
    {
        foreach ($changes as $locale => $change) {
            // Going back to an earlier link: it is the post's link again.
            BlogPostRedirect::query()
                ->where('blog_post_id', $post->id)
                ->where('locale', $locale)
                ->where('slug', $change['to'])
                ->delete();

            BlogPostRedirect::query()->updateOrCreate(
                ['locale' => $locale, 'slug' => $change['from']],
                ['blog_post_id' => $post->id, 'created_by' => $userId],
            );
        }
    }

    private function summary(): array
    {
        $counts = BlogPost::query()
            ->selectRaw('status, count(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status')
            ->map(fn ($count) => (int) $count)
            ->all();

        return [
            'total_count' => array_sum($counts),
            'status_counts' => $counts,
            'draft_count' => $counts['draft'] ?? 0,
            'review_count' => $counts['review'] ?? 0,
            'published_count' => $counts['published'] ?? 0,
            'scheduled_count' => BlogPost::query()
                ->where('status', BlogPost::STATUS_PUBLISHED)
                ->where('published_at', '>', now())
                ->count(),
            'archived_count' => $counts['archived'] ?? 0,
        ];
    }

    private function locale(): string
    {
        $locale = app()->getLocale();

        return in_array($locale, self::LOCALES, true) ? $locale : 'en';
    }
}
