import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { defineConfig } from 'astro/config';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { loadEnv } from 'vite';

import rehypeArchiveMedia from './plugins/rehype-archive-media.mjs';

const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

function normalizeBase(value: string): string {
  const withLeadingSlash = value.startsWith('/') ? value : `/${value}`;
  if (withLeadingSlash === '/') return '/';
  return withLeadingSlash.replace(/\/+$/, '');
}

const base = normalizeBase(env.ARCHIVE_BASE_PATH || '/');
const site = env.PUBLIC_SITE_URL || 'https://ilinblog.ru';

export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'always',
  integrations: [sitemap()],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [
        [rehypeKatex, { strict: 'ignore', throwOnError: true }],
        [rehypeArchiveMedia, { base }],
      ],
    }),
    shikiConfig: {
      theme: 'github-light',
      wrap: true,
    },
  },
});
