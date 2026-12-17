/**
 * Article text is Markdown. A post's images and videos are placed with a line
 * of their own, `{{media:<key>}}`, so they stay where the writer put them when
 * the text around them changes.
 */

const MEDIA_LINE = /^[ \t]*\{\{media:([A-Za-z0-9-]{1,64})\}\}[ \t]*$/;
const MEDIA_LINES = /^[ \t]*\{\{media:([A-Za-z0-9-]{1,64})\}\}[ \t]*$/gm;

export type ArticleBlock = { type: 'markdown'; text: string } | { type: 'media'; key: string };

export function mediaToken(key: string): string {
  return `{{media:${key}}}`;
}

export function splitArticleBody(body: string): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text) {
      blocks.push({ type: 'markdown', text });
    }
    buffer = [];
  };

  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const match = MEDIA_LINE.exec(line);

    if (match) {
      flush();
      blocks.push({ type: 'media', key: match[1] });
    } else {
      buffer.push(line);
    }
  }

  flush();

  return blocks;
}

export function placedMediaKeys(body: string | null | undefined): string[] {
  return [...(body ?? '').matchAll(MEDIA_LINES)].map((match) => match[1]);
}

export function removeMediaLines(body: string, key: string): string {
  return body
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => MEDIA_LINE.exec(line)?.[1] !== key)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Words a reader sees, for the editor's reading-time hint. */
export function readingMinutes(body: string): number {
  // Link targets and image references are not read; punctuation is not counted.
  const text = body
    .replace(MEDIA_LINES, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\]\([^)]*\)/g, ']');
  const words = text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;

  return Math.max(1, Math.ceil(words / 220));
}
