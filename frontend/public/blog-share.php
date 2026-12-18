<?php

/*
 * Blog article pages and the blog sitemap, served from the frontend host.
 *
 * The site is a JavaScript app: apps that build link previews (WhatsApp,
 * Facebook, LinkedIn, Slack...) and crawlers that do not run JavaScript only
 * see the shell's generic title and image. For /{locale}/blog/{slug}, .htaccess
 * sends the request here; this script asks the API for the article and serves
 * the same app shell with the article's own title, description, image and
 * links in its <head>. Readers get the app as on every other page.
 *
 *   /{en|fr}/blog/{slug}  -> app shell with the article's tags; an earlier
 *                            link answers 301 to the current one; an unknown
 *                            article answers 404; if the API cannot be reached
 *                            the plain shell is served and the app takes over.
 *   /blog-sitemap.xml     -> published articles, both languages.
 *   ?health=1             -> {"ok":true}: proves PHP runs here (deploy check).
 *
 * blog-share.config.json is written by the build (vite.config.ts).
 */

declare(strict_types=1);

const BLOG_SHARE_TIMEOUT = 4;

function blog_share_config(): array
{
    $file = __DIR__.'/blog-share.config.json';
    $config = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;

    return is_array($config) ? $config : [];
}

function blog_share_fetch(string $url, string $locale): array
{
    $headers = [
        'Accept: application/json',
        'Accept-Language: '.$locale,
        'X-Locale: '.$locale,
        'User-Agent: TriumphChi-BlogShare/1.0',
    ];

    if (function_exists('curl_init')) {
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => BLOG_SHARE_TIMEOUT,
            CURLOPT_FOLLOWLOCATION => false,
        ]);
        $body = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);

        return [$status, is_string($body) ? $body : ''];
    }

    $context = stream_context_create(['http' => [
        'method' => 'GET',
        'header' => implode("\r\n", $headers),
        'timeout' => BLOG_SHARE_TIMEOUT,
        'ignore_errors' => true,
        'follow_location' => 0,
    ]]);
    $body = @file_get_contents($url, false, $context);
    $status = 0;

    foreach ($http_response_header ?? [] as $line) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $match)) {
            $status = (int) $match[1];
        }
    }

    return [$status, is_string($body) ? $body : ''];
}

function blog_share_escape(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function blog_share_absolute(string $url, string $site): string
{
    if (preg_match('#^https?://#i', $url)) {
        return $url;
    }

    return rtrim($site, '/').'/'.ltrim($url, '/');
}

function blog_share_shell(): string
{
    $shell = @file_get_contents(__DIR__.'/index.html');

    if (! is_string($shell) || $shell === '') {
        http_response_code(503);
        header('Retry-After: 60');
        exit;
    }

    return $shell;
}

function blog_share_send(string $html, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: text/html; charset=UTF-8');
    header('Cache-Control: no-cache');
    echo $html;
    exit;
}

/** Replaces the shell's generic tags with the given ones. */
function blog_share_head(string $shell, string $locale, string $tags): string
{
    $patterns = [
        '#<title>.*?</title>\s*#is',
        '#<meta\b[^>]*\b(?:name|property)="(?:description|robots|og:[^"]*|twitter:[^"]*|article:[^"]*)"[^>]*>\s*#is',
        '#<link\b[^>]*\brel="canonical"[^>]*>\s*#is',
        '#<link\b[^>]*\brel="alternate"[^>]*\bhreflang="[^"]*"[^>]*>\s*#is',
    ];
    $html = (string) preg_replace($patterns, '', $shell);
    $html = (string) preg_replace('#<html\b[^>]*>#i', '<html lang="'.$locale.'">', $html, 1);

    return (string) preg_replace('#</head>#i', $tags."\n  </head>", $html, 1);
}

function blog_share_article(array $config, string $locale, string $slug): void
{
    $api = rtrim((string) ($config['api'] ?? ''), '/');
    $site = rtrim((string) ($config['site'] ?? ''), '/');
    $shell = blog_share_shell();

    if ($api === '' || $site === '') {
        blog_share_send($shell);
    }

    [$status, $body] = blog_share_fetch($api.'/public/blog-posts/'.rawurlencode($slug), $locale);
    $article = $status === 200 ? (json_decode($body, true)['data'] ?? null) : null;

    if ($status === 404) {
        $brand = $config['brand'][$locale] ?? 'TriumphChi Foundation';
        $tags = "    <title>".blog_share_escape($brand)."</title>\n"
            ."    <meta name=\"robots\" content=\"noindex,follow\" />";
        blog_share_send(blog_share_head($shell, $locale, $tags), 404);
    }

    if (! is_array($article)) {
        // The API is unreachable or answered oddly: the app loads and handles it.
        blog_share_send($shell);
    }

    $current = (string) ($article['current_slug'] ?? $slug);

    if ($current !== '' && $current !== $slug) {
        $query = $_SERVER['QUERY_STRING'] ?? '';
        parse_str($query, $params);
        unset($params['locale'], $params['slug']);
        $suffix = $params === [] ? '' : '?'.http_build_query($params);
        header('Location: /'.$locale.'/blog/'.rawurlencode($current).$suffix, true, 301);
        header('Cache-Control: no-cache');
        exit;
    }

    $brand = (string) ($config['brand'][$locale] ?? 'TriumphChi Foundation');
    $title = (string) (($article['current_seo_title'] ?? '') ?: ($article['current_title'] ?? $brand));
    $pageTitle = str_contains($title, 'TriumphChi') ? $title : $title.' | '.$brand;
    $description = (string) (($article['current_seo_description'] ?? '') ?: ($article['current_excerpt'] ?? ''));
    $url = $site.'/'.$locale.'/blog/'.rawurlencode($current);
    $image = blog_share_absolute((string) (($article['featured_image_path'] ?? '') ?: ($config['defaultImage'] ?? '/og/triumphchi-foundation.jpg')), $site);
    $imageAlt = (string) (($article['current_featured_image_alt'] ?? '') ?: $title);
    $slugs = is_array($article['slug'] ?? null) ? $article['slug'] : [];

    $lines = [
        '<title>'.blog_share_escape($pageTitle).'</title>',
        '<meta name="description" content="'.blog_share_escape($description).'" />',
        '<meta name="robots" content="index,follow" />',
        '<link rel="canonical" href="'.blog_share_escape($url).'" />',
    ];

    foreach (['en', 'fr'] as $language) {
        if (! empty($slugs[$language])) {
            $lines[] = '<link rel="alternate" hreflang="'.$language.'" href="'.blog_share_escape($site.'/'.$language.'/blog/'.rawurlencode((string) $slugs[$language])).'" />';
        }
    }

    if (! empty($slugs['en'])) {
        $lines[] = '<link rel="alternate" hreflang="x-default" href="'.blog_share_escape($site.'/en/blog/'.rawurlencode((string) $slugs['en'])).'" />';
    }

    $og = [
        'og:site_name' => $brand,
        'og:type' => 'article',
        'og:locale' => $locale === 'fr' ? 'fr_FR' : 'en_US',
        'og:title' => $pageTitle,
        'og:description' => $description,
        'og:url' => $url,
        'og:image' => $image,
        'og:image:alt' => $imageAlt,
        'article:published_time' => (string) ($article['published_at'] ?? ''),
        'article:modified_time' => (string) ($article['updated_at'] ?? ''),
        'article:section' => (string) ($article['category']['label'] ?? ''),
    ];

    foreach ($og as $property => $content) {
        if ($content !== '') {
            $lines[] = '<meta property="'.$property.'" content="'.blog_share_escape($content).'" />';
        }
    }

    foreach ($article['tags'] ?? [] as $tag) {
        if (! empty($tag['label'])) {
            $lines[] = '<meta property="article:tag" content="'.blog_share_escape((string) $tag['label']).'" />';
        }
    }

    foreach ([
        'twitter:card' => 'summary_large_image',
        'twitter:title' => $pageTitle,
        'twitter:description' => $description,
        'twitter:image' => $image,
        'twitter:image:alt' => $imageAlt,
    ] as $name => $content) {
        $lines[] = '<meta name="'.$name.'" content="'.blog_share_escape($content).'" />';
    }

    $tags = '    '.implode("\n    ", $lines);

    blog_share_send(blog_share_head($shell, $locale, $tags));
}

function blog_share_sitemap(array $config): void
{
    $api = rtrim((string) ($config['api'] ?? ''), '/');
    $site = rtrim((string) ($config['site'] ?? ''), '/');
    [$status, $body] = $api === '' ? [0, ''] : blog_share_fetch($api.'/public/blog/sitemap', 'en');
    $posts = $status === 200 ? (json_decode($body, true)['data']['posts'] ?? null) : null;

    if (! is_array($posts) || $site === '') {
        http_response_code(503);
        header('Retry-After: 300');
        exit;
    }

    $xml = ['<?xml version="1.0" encoding="UTF-8"?>'];
    $xml[] = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">';

    foreach ($posts as $post) {
        $locales = array_values(array_intersect(['en', 'fr'], (array) ($post['locales'] ?? [])));
        $links = [];

        foreach ($locales as $locale) {
            $links[$locale] = $site.'/'.$locale.'/blog/'.rawurlencode((string) ($post['slug'][$locale] ?? ''));
        }

        foreach ($links as $locale => $loc) {
            $xml[] = '  <url>';
            $xml[] = '    <loc>'.blog_share_escape($loc).'</loc>';

            if (! empty($post['updated_at'])) {
                $xml[] = '    <lastmod>'.blog_share_escape((string) $post['updated_at']).'</lastmod>';
            }

            foreach ($links as $language => $href) {
                $xml[] = '    <xhtml:link rel="alternate" hreflang="'.$language.'" href="'.blog_share_escape($href).'" />';
            }

            if (isset($links['en'])) {
                $xml[] = '    <xhtml:link rel="alternate" hreflang="x-default" href="'.blog_share_escape($links['en']).'" />';
            }

            $xml[] = '  </url>';
        }
    }

    $xml[] = '</urlset>';

    http_response_code(200);
    header('Content-Type: application/xml; charset=UTF-8');
    header('Cache-Control: public, max-age=3600');
    echo implode("\n", $xml)."\n";
    exit;
}

if (isset($_GET['health'])) {
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
    echo '{"ok":true}';
    exit;
}

$config = blog_share_config();

if (isset($_GET['sitemap'])) {
    blog_share_sitemap($config);
}

$locale = (string) ($_GET['locale'] ?? '');
$slug = (string) ($_GET['slug'] ?? '');

if (! in_array($locale, ['en', 'fr'], true) || ! preg_match('/^[A-Za-z0-9-]{1,180}$/', $slug)) {
    blog_share_send(blog_share_shell(), 404);
}

blog_share_article($config, $locale, $slug);
