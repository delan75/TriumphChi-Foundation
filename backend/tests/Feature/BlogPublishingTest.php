<?php

namespace Tests\Feature;

use App\Models\BlogPost;
use App\Models\BlogPostRedirect;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class BlogPublishingTest extends TestCase
{
    use RefreshDatabase;

    private const EDITOR = ['blog_posts.view', 'blog_posts.create', 'blog_posts.update', 'blog_posts.publish'];

    public function test_reading_time_is_counted_per_language_without_markdown_syntax(): void
    {
        Sanctum::actingAs($this->user(self::EDITOR));

        $uuid = $this->postJson('/api/v1/blog-posts', [
            'title' => ['en' => 'Reading time', 'fr' => 'Temps de lecture'],
            'body' => [
                'en' => "## A heading\n\n".str_repeat('word ', 440),
                'fr' => '**Élèves** et '.str_repeat('été ', 200),
            ],
            'status' => 'draft',
        ])->assertCreated()
            ->assertJsonPath('data.reading_minutes', 3)
            ->json('data.uuid');

        $this->getJson("/api/v1/blog-posts/{$uuid}", ['X-Locale' => 'fr'])
            ->assertOk()
            ->assertJsonPath('data.reading_minutes', 1);
    }

    public function test_the_first_publisher_stays_on_record(): void
    {
        $first = $this->user(self::EDITOR);
        $second = $this->user(self::EDITOR);

        Sanctum::actingAs($first);
        $uuid = $this->postJson('/api/v1/blog-posts', $this->payload(['status' => 'published']))
            ->assertCreated()
            ->assertJsonPath('data.publisher.id', $first->id)
            ->json('data.uuid');

        Sanctum::actingAs($second);
        $this->putJson("/api/v1/blog-posts/{$uuid}", $this->payload([
            'status' => 'published',
            'excerpt' => ['en' => 'A later correction.'],
        ]))->assertOk()
            ->assertJsonPath('data.publisher.id', $first->id);

        $this->patchJson("/api/v1/blog-posts/{$uuid}/status", ['status' => 'archived'])->assertOk();
        $this->patchJson("/api/v1/blog-posts/{$uuid}/status", ['status' => 'published'])
            ->assertOk()
            ->assertJsonPath('data.publisher.id', $first->id);
    }

    public function test_public_list_pages_through_posts_without_article_text(): void
    {
        foreach (range(1, 3) as $number) {
            $this->publishedPost("note-{$number}", now()->subDays($number));
        }

        $this->getJson('/api/v1/public/blog-posts?per_page=2')
            ->assertOk()
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonMissingPath('data.0.current_body')
            ->assertJsonMissingPath('data.0.current_media');

        $this->getJson('/api/v1/public/blog-posts?per_page=2&page=2')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson('/api/v1/public/blog-posts?per_page=500')->assertStatus(422);

        $this->getJson('/api/v1/public/blog-posts/note-1')
            ->assertOk()
            ->assertJsonPath('data.current_body', 'Text of note-1.');
    }

    public function test_scheduled_posts_stay_hidden_until_their_publish_date(): void
    {
        Sanctum::actingAs($this->user(self::EDITOR));
        $publishAt = now()->addDays(2)->startOfMinute();

        $this->postJson('/api/v1/blog-posts', $this->payload([
            'status' => 'published',
            'published_at' => $publishAt->toIso8601String(),
        ]))->assertCreated()
            ->assertJsonPath('data.is_scheduled', true)
            ->assertJsonPath('data.is_live', false);

        $this->getJson('/api/v1/blog-posts')->assertOk()->assertJsonPath('summary.scheduled_count', 1);
        $this->getJson('/api/v1/public/blog-posts')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/public/blog-posts/school-supplies-arrive')->assertNotFound();

        $this->travelTo($publishAt->copy()->addMinute());

        $this->getJson('/api/v1/public/blog-posts/school-supplies-arrive')->assertOk();
    }

    public function test_changing_a_public_link_needs_permission_and_confirmation_and_keeps_the_old_link(): void
    {
        $post = $this->publishedPost('school-supplies-arrive');
        $payload = $this->payload([
            'status' => 'published',
            'slug' => ['en' => 'supplies-reach-the-school'],
        ]);

        Sanctum::actingAs($this->user(self::EDITOR));
        $this->putJson("/api/v1/blog-posts/{$post->uuid}", $payload)->assertForbidden();

        $linkEditor = $this->user([...self::EDITOR, 'blog_posts.change_link']);
        Sanctum::actingAs($linkEditor);
        $this->putJson("/api/v1/blog-posts/{$post->uuid}", $payload)
            ->assertStatus(422)
            ->assertJsonValidationErrors('slug', 'errors');
        $this->assertSame('school-supplies-arrive', $post->fresh()->slug['en']);

        $this->putJson("/api/v1/blog-posts/{$post->uuid}", [...$payload, 'confirm_link_change' => true])
            ->assertOk()
            ->assertJsonPath('data.slug.en', 'supplies-reach-the-school')
            ->assertJsonPath('data.earlier_links.0.slug', 'school-supplies-arrive');

        $this->getJson('/api/v1/public/blog-posts/school-supplies-arrive')
            ->assertOk()
            ->assertJsonPath('data.current_slug', 'supplies-reach-the-school');

        // The old link keeps pointing at this post: a new post cannot take it.
        $this->postJson('/api/v1/blog-posts', $this->payload([
            'title' => ['en' => 'Another post'],
            'slug' => ['en' => 'school-supplies-arrive'],
        ]))->assertCreated()
            ->assertJsonPath('data.slug.en', 'school-supplies-arrive-2');

        // Going back to the earlier link makes it the post's link again.
        $this->putJson("/api/v1/blog-posts/{$post->uuid}", $this->payload([
            'status' => 'published',
            'slug' => ['en' => 'school-supplies-arrive'],
            'confirm_link_change' => true,
        ]))->assertOk()
            ->assertJsonPath('data.slug.en', 'school-supplies-arrive')
            ->assertJsonPath('data.earlier_links.0.slug', 'supplies-reach-the-school')
            ->assertJsonCount(1, 'data.earlier_links');
    }

    public function test_title_edits_keep_a_public_link_and_drafts_change_links_freely(): void
    {
        $post = $this->publishedPost('school-supplies-arrive');
        Sanctum::actingAs($this->user(self::EDITOR));

        $this->putJson("/api/v1/blog-posts/{$post->uuid}", $this->payload([
            'status' => 'published',
            'title' => ['en' => 'School supplies arrive in the village'],
        ]))->assertOk()
            ->assertJsonPath('data.slug.en', 'school-supplies-arrive');

        $draft = $this->postJson('/api/v1/blog-posts', $this->payload(['title' => ['en' => 'Draft idea']]))
            ->assertCreated()
            ->json('data.uuid');

        $this->putJson("/api/v1/blog-posts/{$draft}", $this->payload([
            'title' => ['en' => 'Draft idea'],
            'slug' => ['en' => 'better-draft-link'],
        ]))->assertOk()
            ->assertJsonPath('data.slug.en', 'better-draft-link')
            ->assertJsonCount(0, 'data.earlier_links');

        $this->assertSame(0, BlogPostRedirect::query()->count());
    }

    public function test_deleting_a_post_needs_the_delete_permission(): void
    {
        $post = $this->publishedPost('school-supplies-arrive');

        Sanctum::actingAs($this->user(self::EDITOR));
        $this->deleteJson("/api/v1/blog-posts/{$post->uuid}")->assertForbidden();

        Sanctum::actingAs($this->user(['blog_posts.view', 'blog_posts.delete']));
        $this->deleteJson("/api/v1/blog-posts/{$post->uuid}")->assertOk();

        $this->assertSoftDeleted($post);
        $this->getJson('/api/v1/public/blog-posts/school-supplies-arrive')->assertNotFound();
    }

    public function test_media_get_keys_and_stay_where_the_text_places_them(): void
    {
        Sanctum::actingAs($this->user(self::EDITOR));

        $response = $this->postJson('/api/v1/blog-posts', $this->payload([
            'body' => ['en' => "First paragraph.\n\n{{media:class-photo}}\n\nSecond paragraph."],
            'media' => [
                ['key' => 'class-photo', 'url' => '/storage/blog-media/class.jpg'],
                ['url' => '/storage/blog-media/unplaced.mp4', 'type' => 'video'],
            ],
        ]))->assertCreated()
            ->assertJsonPath('data.media.0.key', 'class-photo')
            ->assertJsonPath('data.current_media.0.key', 'class-photo');

        $this->assertTrue(Str::isUuid($response->json('data.media.1.key')));
        $this->assertStringContainsString('{{media:class-photo}}', $response->json('data.current_body'));
    }

    public function test_sitemap_lists_published_articles_only(): void
    {
        $this->publishedPost('school-supplies-arrive');
        BlogPost::create([
            'title' => ['en' => 'Private draft'],
            'slug' => ['en' => 'private-draft'],
            'body' => ['en' => 'Draft.'],
            'status' => BlogPost::STATUS_DRAFT,
        ]);

        $this->getJson('/api/v1/public/blog/sitemap')
            ->assertOk()
            ->assertJsonCount(1, 'data.posts')
            ->assertJsonPath('data.posts.0.slug.en', 'school-supplies-arrive')
            ->assertJsonPath('data.posts.0.locales', ['en', 'fr']);
    }

    public function test_migration_moves_paragraph_positions_into_the_text(): void
    {
        $id = DB::table('blog_posts')->insertGetId([
            'uuid' => (string) Str::uuid(),
            'reference' => 'BLOG-LEGACY-1',
            'title' => json_encode(['en' => 'Legacy']),
            'slug' => json_encode(['en' => 'legacy']),
            'body' => json_encode(['en' => "One.\n\nTwo.\n\nThree.", 'fr' => "Un.\n\nDeux."]),
            'status' => 'published',
            'reading_minutes' => 4,
            'metadata' => json_encode(['media' => [
                ['url' => '/a.jpg', 'position' => 0],
                ['url' => '/b.jpg', 'position' => 2],
                ['url' => '/c.jpg', 'position' => 9],
            ]]),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $migration = require database_path('migrations/2026_12_18_000001_revamp_blog_posts.php');
        (fn () => $this->placeExistingMedia())->call($migration);

        $row = DB::table('blog_posts')->find($id);
        $media = json_decode($row->metadata, true)['media'];
        $body = json_decode($row->body, true);
        [$a, $b, $c] = array_map(fn ($item) => '{{media:'.$item['key'].'}}', $media);

        $this->assertSame("{$a}\n\nOne.\n\nTwo.\n\n{$b}\n\nThree.\n\n{$c}", $body['en']);
        $this->assertSame("{$a}\n\nUn.\n\nDeux.\n\n{$b}\n\n{$c}", $body['fr']);
        $this->assertSame(['en' => 1, 'fr' => 1], json_decode($row->reading_time, true));

        // Running it again changes nothing.
        (fn () => $this->placeExistingMedia())->call($migration);
        $this->assertSame($body, json_decode(DB::table('blog_posts')->find($id)->body, true));
    }

    private function publishedPost(string $slug, $publishedAt = null): BlogPost
    {
        return BlogPost::create([
            'title' => ['en' => Str::headline($slug), 'fr' => Str::headline($slug)],
            'slug' => ['en' => $slug, 'fr' => $slug],
            'body' => ['en' => "Text of {$slug}."],
            'status' => BlogPost::STATUS_PUBLISHED,
            'published_at' => $publishedAt ?? now()->subDay(),
        ]);
    }

    private function payload(array $overrides = []): array
    {
        return [
            'title' => ['en' => 'School supplies arrive'],
            'body' => ['en' => 'Books and uniforms reached the school this week.'],
            'status' => 'draft',
            ...$overrides,
        ];
    }

    private function user(array $permissions = []): User
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $user = User::create([
            'name' => 'Blog Editor '.Str::random(6),
            'email' => Str::random(8).'@example.org',
            'password' => 'secret-password',
            'preferred_locale' => 'en',
            'status' => User::STATUS_ACTIVE,
            'email_verified_at' => now(),
        ]);

        foreach ($permissions as $permission) {
            Permission::findOrCreate($permission, 'web');
        }

        $user->givePermissionTo($permissions);

        return $user;
    }
}
