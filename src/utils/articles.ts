import { getCollection, type CollectionEntry } from 'astro:content';

export type ArticleEntry = CollectionEntry<'articles'>;

export interface ArchiveCategory {
  name: string;
  slug: string;
  count: number;
}

export async function getPublishedArticles(): Promise<ArticleEntry[]> {
  const articles = await getCollection('articles', ({ data }) => !data.draft);
  return articles.sort(
    (left, right) =>
      right.data.publishedAt.valueOf() - left.data.publishedAt.valueOf() ||
      right.data.legacyId - left.data.legacyId,
  );
}

export function getCategories(articles: ArticleEntry[]): ArchiveCategory[] {
  const categories = new Map<string, ArchiveCategory>();

  for (const article of articles) {
    const current = categories.get(article.data.categorySlug);
    if (current) {
      current.count += 1;
    } else {
      categories.set(article.data.categorySlug, {
        name: article.data.category,
        slug: article.data.categorySlug,
        count: 1,
      });
    }
  }

  return [...categories.values()].sort((left, right) =>
    left.name.localeCompare(right.name, 'ru'),
  );
}
