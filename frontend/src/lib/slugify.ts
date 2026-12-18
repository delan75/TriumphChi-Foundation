export function slugify(text: string): string {
  return text
    .toString()
    .normalize('NFD') // split an accented letter in the base letter and the accent
    .replace(/[\u0300-\u036f]/g, '') // remove all previously split accents
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '') // keep letters, numbers, spaces and hyphens
    .replace(/[\s-]+/g, '-') // one hyphen between words
    .replace(/^-+|-+$/g, '');
}
