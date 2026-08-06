import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string().min(1),
    slug: z.string().min(1),
    legacyId: z.number().int().positive(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().nullable(),
    legacyPublishedAt: z.string().min(1),
    category: z.string().min(1),
    categorySlug: z.string().min(1),
    tags: z.array(z.string()).default([]),
    originalUrl: z.string().min(1),
    historicalViews: z.number().int().nonnegative(),
    draft: z.boolean(),
    language: z.enum(['ru', 'en']),
    authorId: z.number().int().positive(),
    author: z.string().min(1),
    previewImage: z.string().nullable(),
    description: z.string().min(1),
  }),
});

export const collections = { articles };
