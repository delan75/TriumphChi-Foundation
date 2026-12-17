/** Text edits for the article editor's Markdown toolbar. */

export interface TextEdit {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

const LINE_MARKER = /^(#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s?)/;

/** Wraps the selection, e.g. **bold**; with no selection a placeholder is selected. */
export function wrapSelection(
  text: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder: string,
): TextEdit {
  const selected = text.slice(start, end) || placeholder;
  const next = `${text.slice(0, start)}${before}${selected}${after}${text.slice(end)}`;

  return {
    text: next,
    selectionStart: start + before.length,
    selectionEnd: start + before.length + selected.length,
  };
}

/**
 * Puts a marker (heading, list, quote) at the start of every selected line,
 * replacing any marker already there. Applying the same marker again removes it.
 */
export function prefixLines(
  text: string,
  start: number,
  end: number,
  marker: (index: number) => string,
): TextEdit {
  const lineStart = text.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const searchFrom = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const lineEndIndex = text.indexOf('\n', searchFrom);
  const lineEnd = lineEndIndex === -1 ? text.length : lineEndIndex;
  const lines = text.slice(lineStart, lineEnd).split('\n');
  const alreadyMarked = lines.every((line, index) => {
    const wanted = marker(index);
    return /^\d+\.\s$/.test(wanted) ? /^\d+\.\s/.test(line) : line.startsWith(wanted);
  });
  const updated = lines
    .map((line, index) => {
      const bare = line.replace(LINE_MARKER, '');
      if (alreadyMarked || bare.trim() === '') {
        return alreadyMarked ? bare : line;
      }
      return `${marker(index)}${bare}`;
    })
    .join('\n');

  return {
    text: `${text.slice(0, lineStart)}${updated}${text.slice(lineEnd)}`,
    selectionStart: lineStart,
    selectionEnd: lineStart + updated.length,
  };
}

/**
 * Inserts a block (a media line) on its own, after the paragraph holding the
 * cursor, so a sentence is never split.
 */
export function insertBlockAfterParagraph(text: string, cursor: number, block: string): TextEdit {
  const paragraphEnd = text.indexOf('\n\n', Math.max(0, cursor));
  const at =
    cursor <= 0 && text.trim() !== '' ? 0 : paragraphEnd === -1 ? text.length : paragraphEnd;

  const before = text.slice(0, at).replace(/\s+$/, '');
  const after = text.slice(at).replace(/^\s+/, '');
  const next = [before, block, after].filter((part) => part !== '').join('\n\n');
  const caret = (before ? before.length + 2 : 0) + block.length;

  return { text: next, selectionStart: caret, selectionEnd: caret };
}
