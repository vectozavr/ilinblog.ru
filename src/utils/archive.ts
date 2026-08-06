const baseUrl = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export function withBase(path = ''): string {
  if (/^(?:[a-z]+:)?\/\//i.test(path) || path.startsWith('data:')) return path;
  if (path.startsWith('#') || path.startsWith('mailto:') || path.startsWith('tel:')) return path;
  return `${baseUrl}${path.replace(/^\/+/, '')}`;
}

export function mediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  return withBase(path);
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatViews(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(value);
}

export function formatArticleCount(value: number): string {
  const mod100 = value % 100;
  const mod10 = value % 10;
  const noun = mod100 >= 11 && mod100 <= 14
    ? 'статей'
    : mod10 === 1
      ? 'статья'
      : mod10 >= 2 && mod10 <= 4
        ? 'статьи'
        : 'статей';
  return `${value} ${noun}`;
}
