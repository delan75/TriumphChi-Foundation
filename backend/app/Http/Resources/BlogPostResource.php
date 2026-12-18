<?php

namespace App\Http\Resources;

use App\Models\BlogPostRedirect;
use App\Support\Blog\BlogMarkdown;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BlogPostResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $locale = in_array(app()->getLocale(), ['en', 'fr'], true) ? app()->getLocale() : 'en';
        // The public list shows cards only; the article text is fetched per article.
        $withContent = ! $request->routeIs('api.v1.public.blog-posts.index');
        $currentBody = $this->localized($this->body, $locale);
        $media = $this->metadata['media'] ?? [];
        $readingTime = $this->reading_time ?? [];

        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'reference' => $this->reference,
            'title' => $this->title,
            'current_title' => $this->localized($this->title, $locale),
            'slug' => $this->slug,
            'current_slug' => $this->localized($this->slug, $locale),
            'excerpt' => $this->excerpt,
            'current_excerpt' => $this->localized($this->excerpt, $locale),
            'body' => $this->when($withContent, $this->body),
            'current_body' => $this->when($withContent, $currentBody),
            'status' => $this->status,
            'status_label' => __('labels.blog_post_statuses.'.$this->status),
            'is_live' => $this->isLive(),
            'is_scheduled' => $this->isScheduled(),
            'link_has_been_public' => $this->linkHasBeenPublic(),
            'is_featured' => $this->is_featured,
            'featured_image_path' => $this->featured_image_path,
            'featured_image_alt' => $this->featured_image_alt,
            'current_featured_image_alt' => $this->localized($this->featured_image_alt, $locale),
            'seo_title' => $this->seo_title,
            'current_seo_title' => $this->localized($this->seo_title, $locale) ?: $this->localized($this->title, $locale),
            'seo_description' => $this->seo_description,
            'current_seo_description' => $this->localized($this->seo_description, $locale)
                ?: $this->localized($this->excerpt, $locale)
                ?: ($withContent ? BlogMarkdown::summary($currentBody) : null),
            'media' => $this->when($withContent, $media),
            'current_media' => $this->when($withContent, fn () => $this->localizedMedia($media, $locale)),
            'reading_minutes' => (int) ($readingTime[$locale] ?? $readingTime['en'] ?? $this->reading_minutes),
            'published_at' => $this->published_at,
            'archived_at' => $this->archived_at,
            'category' => $this->whenLoaded('category', fn () => $this->category ? BlogCategoryResource::make($this->category) : null),
            'tags' => $this->whenLoaded('tags', fn () => BlogTagResource::collection($this->tags)->resolve()),
            'author' => $this->whenLoaded('author', fn () => $this->author ? [
                'id' => $this->author->id,
                'name' => $this->author->name,
                'email' => $request->user()?->can('blog_posts.view') ? $this->author->email : null,
            ] : null),
            'publisher' => $this->whenLoaded('publisher', fn () => $this->publisher ? [
                'id' => $this->publisher->id,
                'name' => $this->publisher->name,
            ] : null),
            'earlier_links' => $this->whenLoaded('redirects', fn () => $this->redirects
                ->map(fn (BlogPostRedirect $redirect) => [
                    'locale' => $redirect->locale,
                    'slug' => $redirect->slug,
                    'created_at' => $redirect->created_at,
                ])
                ->values()
                ->all()),
            'permissions' => [
                'can_view' => $request->user()?->can('blog_posts.view') ?? false,
                'can_create' => $request->user()?->can('blog_posts.create') ?? false,
                'can_update' => $request->user()?->can('blog_posts.update') ?? false,
                'can_publish' => $request->user()?->can('blog_posts.publish') ?? false,
                'can_delete' => $request->user()?->can('blog_posts.delete') ?? false,
                'can_change_link' => $request->user()?->can('blog_posts.change_link') ?? false,
            ],
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }

    private function localized(?array $value, string $locale): ?string
    {
        return $value[$locale] ?? $value['en'] ?? collect($value)->filter()->first();
    }

    private function localizedMedia(array $items, string $locale): array
    {
        return collect($items)
            ->map(fn (array $item) => [
                'key' => $item['key'] ?? null,
                'type' => $item['type'] ?? 'image',
                'url' => $item['url'] ?? null,
                'title' => $this->localized($item['title'] ?? null, $locale),
                'alt' => $this->localized($item['alt'] ?? null, $locale),
                'caption' => $this->localized($item['caption'] ?? null, $locale),
                'credit' => $item['credit'] ?? null,
                'position' => (int) ($item['position'] ?? 0),
                'layout' => $item['layout'] ?? 'full',
            ])
            ->filter(fn (array $item) => filled($item['url']))
            ->values()
            ->all();
    }
}
