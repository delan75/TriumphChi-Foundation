<?php

namespace App\Support\Blog;

use Illuminate\Support\Str;

/**
 * Article text is Markdown. Images and videos from the post's media list are
 * placed with a line of their own: {{media:<key>}}. The website renders the
 * Markdown without raw HTML; this class only reads it (word counts, plain-text
 * summaries, placed media).
 */
final class BlogMarkdown
{
    public const WORDS_PER_MINUTE = 220;

    private const MEDIA_LINE = '/^[ \t]*\{\{media:([A-Za-z0-9-]{1,64})\}\}[ \t]*$/m';

    public static function mediaToken(string $key): string
    {
        return '{{media:'.$key.'}}';
    }

    public static function isMediaKey(mixed $value): bool
    {
        return is_string($value) && preg_match('/^[A-Za-z0-9-]{1,64}$/', $value) === 1;
    }

    /**
     * @return list<string>
     */
    public static function mediaKeys(?string $markdown): array
    {
        if (! filled($markdown)) {
            return [];
        }

        preg_match_all(self::MEDIA_LINE, $markdown, $matches);

        return array_values(array_unique($matches[1]));
    }

    public static function plainText(?string $markdown): string
    {
        if (! filled($markdown)) {
            return '';
        }

        $html = Str::markdown((string) preg_replace(self::MEDIA_LINE, '', $markdown), [
            'html_input' => 'strip',
            'allow_unsafe_links' => false,
        ]);
        $text = html_entity_decode((string) preg_replace('/<[^>]+>/', ' ', $html), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }

    public static function wordCount(string $text): int
    {
        return (int) preg_match_all("/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/u", $text);
    }

    public static function readingMinutes(?string $markdown): int
    {
        return max(1, (int) ceil(self::wordCount(self::plainText($markdown)) / self::WORDS_PER_MINUTE));
    }

    public static function summary(?string $markdown, int $limit = 160): string
    {
        return Str::limit(self::plainText($markdown), $limit, '…', preserveWords: true);
    }
}
