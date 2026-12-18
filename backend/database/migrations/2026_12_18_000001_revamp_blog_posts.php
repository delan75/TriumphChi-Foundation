<?php

use App\Support\Blog\BlogMarkdown;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const LINK_PERMISSION = 'blog_posts.change_link';

    public function up(): void
    {
        Schema::create('blog_post_redirects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('blog_post_id')->constrained()->cascadeOnDelete();
            $table->string('locale', 5);
            $table->string('slug', 180);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['locale', 'slug']);
        });

        Schema::table('blog_posts', function (Blueprint $table) {
            $table->json('reading_time')->nullable()->after('reading_minutes');
        });

        $this->placeExistingMedia();
        $this->addLinkPermission();
    }

    public function down(): void
    {
        Schema::dropIfExists('blog_post_redirects');

        Schema::table('blog_posts', function (Blueprint $table) {
            $table->dropColumn('reading_time');
        });

        if (Schema::hasTable('permissions')) {
            DB::table('permissions')->where('name', self::LINK_PERMISSION)->delete();
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }

    /**
     * Media used to be placed by paragraph number. Each item now gets a key and
     * a {{media:key}} line in the text, so it stays put when the text changes.
     */
    private function placeExistingMedia(): void
    {
        DB::table('blog_posts')->orderBy('id')->each(function (object $post) {
            $body = $this->decode($post->body);
            $metadata = $this->decode($post->metadata);
            $media = is_array($metadata['media'] ?? null) ? $metadata['media'] : [];

            foreach ($media as $index => $item) {
                if (! is_array($item)) {
                    continue;
                }

                $media[$index]['key'] = BlogMarkdown::isMediaKey($item['key'] ?? null)
                    ? $item['key']
                    : (string) Str::uuid();
            }

            foreach (['en', 'fr'] as $locale) {
                if (filled($body[$locale] ?? null)) {
                    $body[$locale] = $this->withMediaTokens((string) $body[$locale], $media);
                }
            }

            $readingTime = [
                'en' => BlogMarkdown::readingMinutes($body['en'] ?? ''),
                'fr' => filled($body['fr'] ?? null) ? BlogMarkdown::readingMinutes($body['fr']) : null,
            ];

            if ($media !== []) {
                $metadata['media'] = array_values($media);
            }

            DB::table('blog_posts')->where('id', $post->id)->update([
                'body' => json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'metadata' => $metadata === [] ? $post->metadata : json_encode($metadata, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'reading_time' => json_encode($readingTime),
                'reading_minutes' => $readingTime['en'],
            ]);
        });
    }

    private function withMediaTokens(string $body, array $media): string
    {
        $placed = BlogMarkdown::mediaKeys($body);
        $pending = collect($media)
            ->filter(fn ($item) => is_array($item) && filled($item['url'] ?? null) && ! in_array($item['key'], $placed, true))
            ->values();

        if ($pending->isEmpty()) {
            return $body;
        }

        $paragraphs = array_values(array_filter(
            array_map('trim', preg_split('/\R{2,}/', str_replace("\r\n", "\n", $body)) ?: []),
            fn (string $paragraph) => $paragraph !== '',
        ));
        $count = count($paragraphs);
        $blocks = [];

        foreach ($pending as $item) {
            $after = max(0, min($count, (int) ($item['position'] ?? 0)));
            $blocks[$after][] = BlogMarkdown::mediaToken($item['key']);
        }

        $output = $blocks[0] ?? [];

        foreach ($paragraphs as $index => $paragraph) {
            $output[] = $paragraph;
            array_push($output, ...($blocks[$index + 1] ?? []));
        }

        return implode("\n\n", $output);
    }

    private function addLinkPermission(): void
    {
        if (! Schema::hasTable('permissions') || ! Schema::hasTable('roles')) {
            return;
        }

        $now = now();
        $permissionId = DB::table('permissions')
            ->where('name', self::LINK_PERMISSION)
            ->where('guard_name', 'web')
            ->value('id');

        if (! $permissionId) {
            $values = [
                'name' => self::LINK_PERMISSION,
                'guard_name' => 'web',
                'created_at' => $now,
                'updated_at' => $now,
            ];

            if (Schema::hasColumn('permissions', 'group')) {
                $values['group'] = 'blog';
            }

            $permissionId = DB::table('permissions')->insertGetId($values);
        }

        $roleIds = DB::table('roles')
            ->whereIn('name', ['administrator', 'super_administrator'])
            ->where('guard_name', 'web')
            ->pluck('id');

        foreach ($roleIds as $roleId) {
            DB::table('role_has_permissions')->insertOrIgnore([
                'permission_id' => $permissionId,
                'role_id' => $roleId,
            ]);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    private function decode(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }

        $decoded = is_string($value) ? json_decode($value, true) : null;

        return is_array($decoded) ? $decoded : [];
    }
};
