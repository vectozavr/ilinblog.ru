import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import { loadEnv } from 'vite';
import { parse as parseYaml } from 'yaml';

interface ArticleFrontmatter {
  title?: unknown;
  slug?: unknown;
  legacyId?: unknown;
  publishedAt?: unknown;
  previewImage?: unknown;
  categorySlug?: unknown;
  originalUrl?: unknown;
  draft?: unknown;
  authorId?: unknown;
}

const root = path.resolve(import.meta.dirname, '..');
const contentRoot = path.join(root, 'src/content/articles');
const publicRoot = path.join(root, 'public');
const distRoot = path.join(root, 'dist');
const env = loadEnv(process.env.NODE_ENV ?? 'production', root, '');
const base = normalizeBase(env.ARCHIVE_BASE_PATH || '/');
const siteOrigin = new URL(env.PUBLIC_SITE_URL || 'https://ivanilin.org').origin;

const errors: string[] = [];
const warnings: string[] = [];
const slugs = new Map<string, string>();
const categorySlugs = new Set<string>();
let checkedMedia = 0;
let checkedPublicationPdfs = 0;
let checkedPublicationCovers = 0;

const markdownFiles = (await walk(contentRoot)).filter((file) => file.endsWith('.md'));

for (const file of markdownFiles) {
  const source = await readFile(file, 'utf8');
  const relativeFile = path.relative(root, file);
  const parsed = readFrontmatter(source, relativeFile);
  if (!parsed) continue;

  const { data, body } = parsed;
  const title = asNonEmptyString(data.title);
  const slug = asNonEmptyString(data.slug);
  const categorySlug = asNonEmptyString(data.categorySlug);
  const legacyId = typeof data.legacyId === 'number' ? data.legacyId : undefined;

  if (!title) errors.push(`${relativeFile}: отсутствует title`);
  if (!slug) {
    errors.push(`${relativeFile}: отсутствует slug`);
  } else {
    const duplicate = slugs.get(slug);
    if (duplicate) errors.push(`${relativeFile}: slug «${slug}» уже используется в ${duplicate}`);
    slugs.set(slug, relativeFile);
  }

  if (categorySlug) categorySlugs.add(categorySlug);
  if (data.draft !== false) errors.push(`${relativeFile}: опубликованная коллекция содержит draft != false`);
  if (legacyId === 61 || legacyId === 64 || legacyId === 66 || data.authorId === 7) {
    errors.push(`${relativeFile}: исключённая статья попала в публичную коллекцию`);
  }
  if (legacyId === 24) {
    if (title !== 'Как развивался ilinblog') {
      errors.push(`${relativeFile}: архивная редакция статьи 24 имеет неверный заголовок`);
    }
    if (/ilinblog@yandex\.ru|Заявку на регистрацию аккаунта автора/i.test(body)) {
      errors.push(`${relativeFile}: в статье 24 остались устаревшие инструкции для авторов`);
    }
    if (!body.includes('За тем, как развивался этот сайт в последнее время')) {
      errors.push(`${relativeFile}: в статье 24 потерян исходный раздел об истории сайта`);
    }
  }

  const publishedAt = asNonEmptyString(data.publishedAt);
  if (!publishedAt || !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt) || Number.isNaN(Date.parse(`${publishedAt}T00:00:00Z`))) {
    errors.push(`${relativeFile}: некорректная дата publishedAt`);
  }

  const originalUrl = asNonEmptyString(data.originalUrl);
  if (!originalUrl || !/^\/article\.php\?id_article=\d+$/.test(originalUrl)) {
    errors.push(`${relativeFile}: originalUrl не соответствует legacy-маршруту`);
  }

  if (source.includes('\uFFFD')) errors.push(`${relativeFile}: найден символ повреждённой UTF-8 кодировки`);
  if (/i@ilinblog\.ru/i.test(source)) {
    errors.push(`${relativeFile}: найден неработающий архивный email i@ilinblog.ru`);
  }
  if (/ilinblog\.ru\/article\.php\?id_article=/i.test(body)) {
    errors.push(`${relativeFile}: осталась непереписанная внутренняя ссылка на legacy-статью`);
  }
  if (/(?:src|href)=["']?\/?public\/(?:img|gifs)\//i.test(body)) {
    errors.push(`${relativeFile}: остался legacy-путь к локальному медиа`);
  }
  const escapedMathCommand = findDoubledMathCommand(body);
  if (escapedMathCommand) {
    errors.push(
      `${relativeFile}: LaTeX-команда ${escapedMathCommand} ошибочно экранирована двойным обратным слешем`,
    );
  }

  if (slug) {
    const bodyUrls = extractBodyMediaUrls(body);
    const preview = asNonEmptyString(data.previewImage);
    if (preview) bodyUrls.add(preview);

    for (const url of bodyUrls) {
      if (isExternal(url)) continue;
      const publicPath = resolveArticleAsset(url, slug);
      if (!publicPath) continue;
      checkedMedia += 1;
      if (!(await exists(path.join(publicRoot, publicPath)))) {
        errors.push(`${relativeFile}: отсутствует локальный ресурс ${url} → public/${publicPath}`);
      }
    }
  }
}

if (markdownFiles.length === 0) errors.push('В Content Collection нет статей');

try {
  const legacyData = JSON.parse(
    await readFile(path.join(root, 'src/data/legacy-site-data.json'), 'utf8'),
  ) as { research?: Array<Record<string, unknown>> };
  const research = legacyData.research ?? [];
  if (research.length !== 7) {
    errors.push(`В разделе «Статьи и исследования» ожидалось 7 работ, найдено ${research.length}`);
  }

  const publicationLinks = new Set<string>();
  for (const item of research) {
    const title = asNonEmptyString(item.title) ?? 'Работа без названия';
    const link = asNonEmptyString(item.link);
    const cover = asNonEmptyString(item.cover);
    if (!cover || !cover.startsWith('archive-media/')) {
      errors.push(`${title}: отсутствует локальная обложка`);
    } else if (!(await exists(path.join(publicRoot, cover)))) {
      errors.push(`${title}: обложка отсутствует в public/${cover}`);
    } else {
      checkedPublicationCovers += 1;
    }

    if (!link || !link.startsWith('archive-media/publications/') || !link.endsWith('.pdf')) {
      errors.push(`${title}: некорректный путь к PDF`);
      continue;
    }
    if (publicationLinks.has(link)) errors.push(`${title}: дублирующийся путь к PDF ${link}`);
    publicationLinks.add(link);

    const pdfPath = path.join(publicRoot, link);
    if (!(await exists(pdfPath))) {
      errors.push(`${title}: PDF отсутствует в public/${link}`);
      continue;
    }
    const signature = (await readFile(pdfPath)).subarray(0, 5).toString('ascii');
    if (signature !== '%PDF-') {
      errors.push(`${title}: файл public/${link} не является PDF`);
      continue;
    }
    if (item.available !== true) errors.push(`${title}: работа ошибочно помечена как недоступная`);
    checkedPublicationPdfs += 1;
  }
} catch (error) {
  errors.push(`Не удалось проверить раздел «Статьи и исследования»: ${String(error)}`);
}

const distFiles = await walkSafe(distRoot);
const htmlFiles = distFiles.filter((file) => file.endsWith('.html'));
if (htmlFiles.length === 0) {
  errors.push('dist не содержит HTML; сначала выполните production build');
} else {
  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    const pageUrl = routeUrlForDistFile(file);

    if (html.includes('\uFFFD')) errors.push(`${path.relative(root, file)}: повреждённая UTF-8 кодировка`);
    if (/i@ilinblog\.ru/i.test(html)) {
      errors.push(`${path.relative(root, file)}: найден неработающий архивный email i@ilinblog.ru`);
    }
    if (html.includes('class="katex-error"')) {
      errors.push(`${path.relative(root, file)}: найдена неотрендеренная LaTeX-формула`);
    }
    const escapedRenderedCommand = findDoubledRenderedMathCommand(html);
    if (escapedRenderedCommand) {
      errors.push(
        `${path.relative(root, file)}: в собранном HTML найдена повреждённая LaTeX-команда ${escapedRenderedCommand}`,
      );
    }
    if (!/<html\s[^>]*lang=["'](?:ru|en)["']/i.test(html)) {
      errors.push(`${path.relative(root, file)}: отсутствует корректный lang`);
    }

    for (const target of extractHtmlTargets(html)) {
      const resolved = resolveInternalTarget(target, pageUrl);
      if (!resolved) continue;

      const distTarget = distPathForUrl(resolved);
      if (!distTarget) continue;
      if (!(await exists(distTarget))) {
        errors.push(
          `${path.relative(root, file)}: битая внутренняя ссылка ${target} → ${path.relative(root, distTarget)}`,
        );
      }
    }
  }
}

for (const slug of slugs.keys()) {
  const route = path.join(distRoot, 'articles', slug, 'index.html');
  if (!(await exists(route))) errors.push(`Не создан маршрут статьи /articles/${slug}/`);
}

for (const slug of categorySlugs) {
  const route = path.join(distRoot, 'category', slug, 'index.html');
  if (!(await exists(route))) errors.push(`Не создан маршрут категории /category/${slug}/`);
}

const requiredRoutes = [
  path.join(distRoot, 'index.html'),
  path.join(distRoot, 'about/index.html'),
  path.join(distRoot, 'category/index.html'),
  path.join(distRoot, 'publications/index.html'),
];
for (const route of requiredRoutes) {
  if (!(await exists(route))) errors.push(`Не создан обязательный маршрут ${path.relative(distRoot, route)}`);
}

const homePagePath = path.join(distRoot, 'index.html');
if (await exists(homePagePath)) {
  const homePage = await readFile(homePagePath, 'utf8');
  if (homePage.includes('Новости старого сайта')) {
    errors.push('На главной странице остался раздел «Новости старого сайта»');
  }
  if (homePage.includes('class="publication-card"')) {
    errors.push('Карточки публикаций остались на главной странице');
  }
}

const publicationsPagePath = path.join(distRoot, 'publications/index.html');
if (await exists(publicationsPagePath)) {
  const publicationsPage = await readFile(publicationsPagePath, 'utf8');
  const publicationCardCount = publicationsPage.match(/class="publication-card"/g)?.length ?? 0;
  if (publicationCardCount !== 7) {
    errors.push(`На странице публикаций ожидалось 7 карточек, найдено ${publicationCardCount}`);
  }
  const publicationYears = [...publicationsPage.matchAll(/data-publication-year="(\d{4})"/g)]
    .map((match) => Number(match[1]));
  if (publicationYears.some((year, index) => index > 0 && year > publicationYears[index - 1]!)) {
    errors.push('Работы на странице публикаций расположены не от новых к старым');
  }
}

const report = {
  articles: markdownFiles.length,
  categories: categorySlugs.size,
  htmlPages: htmlFiles.length,
  localMediaReferencesChecked: checkedMedia,
  publicationPdfsChecked: checkedPublicationPdfs,
  publicationCoversChecked: checkedPublicationCovers,
  warnings: warnings.length,
  errors: errors.length,
};

console.log(`Validation summary: ${JSON.stringify(report)}`);
for (const warning of warnings) console.warn(`WARN: ${warning}`);
for (const error of errors) console.error(`ERROR: ${error}`);

if (errors.length > 0) process.exitCode = 1;

function readFrontmatter(
  source: string,
  relativeFile: string,
): { data: ArticleFrontmatter; body: string } | undefined {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    errors.push(`${relativeFile}: отсутствует корректный YAML frontmatter`);
    return undefined;
  }

  try {
    return { data: parseYaml(match[1] ?? '') as ArticleFrontmatter, body: match[2] ?? '' };
  } catch (error) {
    errors.push(`${relativeFile}: YAML не разобран (${String(error)})`);
    return undefined;
  }
}

function findDoubledMathCommand(markdown: string): string | undefined {
  const withoutCode = markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, '');

  for (const match of withoutCode.matchAll(/\$\$([\s\S]*?)\$\$|(?<!\$)\$(?!\$)([^$\n]+?)\$(?!\$)/g)) {
    const math = match[1] ?? match[2] ?? '';
    const doubledCommand = math.match(/\\\\[A-Za-z]+/)?.[0];
    if (doubledCommand) return doubledCommand;
  }

  return undefined;
}

function findDoubledRenderedMathCommand(html: string): string | undefined {
  for (const match of html.matchAll(
    /<annotation\b[^>]*encoding=["']application\/x-tex["'][^>]*>([\s\S]*?)<\/annotation>/gi,
  )) {
    const doubledCommand = (match[1] ?? '').match(/\\\\[A-Za-z]+/)?.[0];
    if (doubledCommand) return doubledCommand;
  }

  return undefined;
}

function extractBodyMediaUrls(body: string): Set<string> {
  const urls = new Set<string>();
  for (const match of body.matchAll(/!\[[^\]]*]\((?:<([^>]+)>|([^\s)]+))(?:\s+["'][^"']*["'])?\)/g)) {
    const value = (match[1] ?? match[2])?.trim();
    if (value) urls.add(value);
  }
  for (const match of body.matchAll(/<(?:img|source|video)\b[^>]*(?:src|poster)\s*=\s*["']([^"']+)["']/gi)) {
    const value = match[1]?.trim();
    if (value) urls.add(value);
  }
  return urls;
}

function extractHtmlTargets(html: string): Set<string> {
  const targets = new Set<string>();
  for (const match of html.matchAll(/\b(?:href|src|poster)=["']([^"']+)["']/gi)) {
    const value = match[1]?.trim();
    if (value) targets.add(value.replace(/&amp;/g, '&'));
  }
  return targets;
}

function resolveArticleAsset(value: string, slug: string): string | undefined {
  try {
    const page = new URL(withBasePath(`articles/${slug}/`), 'https://archive.invalid');
    const target = new URL(value, page);
    if (target.pathname.startsWith('/archive-media/')) {
      return decodeURIComponent(target.pathname.replace(/^\/+/, ''));
    }
    const relative = stripBase(target.pathname);
    if (relative === undefined || !relative.startsWith('archive-media/')) return undefined;
    return decodeURIComponent(relative);
  } catch {
    return undefined;
  }
}

function resolveInternalTarget(target: string, pageUrl: URL): URL | undefined {
  if (/^(?:mailto:|tel:|data:|javascript:|#)/i.test(target)) return undefined;

  try {
    const resolved = new URL(target, pageUrl);
    if (resolved.origin !== pageUrl.origin && resolved.origin !== siteOrigin) return undefined;
    if (stripBase(resolved.pathname) === undefined) return undefined;
    return resolved;
  } catch {
    warnings.push(`Невозможно разобрать URL ${target}`);
    return undefined;
  }
}

function distPathForUrl(url: URL): string | undefined {
  const relative = stripBase(url.pathname);
  if (relative === undefined) return undefined;
  const decoded = decodeURIComponent(relative);
  if (decoded === '' || decoded.endsWith('/')) return path.join(distRoot, decoded, 'index.html');
  if (path.extname(decoded)) return path.join(distRoot, decoded);
  return path.join(distRoot, decoded, 'index.html');
}

function routeUrlForDistFile(file: string): URL {
  const relative = path.relative(distRoot, file).split(path.sep).join('/');
  const route = relative === 'index.html'
    ? ''
    : relative.endsWith('/index.html')
      ? relative.slice(0, -'index.html'.length)
      : relative;
  return new URL(withBasePath(route), 'https://archive.invalid');
}

function withBasePath(route: string): string {
  const cleanRoute = route.replace(/^\/+/, '');
  return base === '/' ? `/${cleanRoute}` : `${base}/${cleanRoute}`;
}

function stripBase(pathname: string): string | undefined {
  if (base === '/') return pathname.replace(/^\/+/, '');
  if (pathname === base || pathname === `${base}/`) return '';
  if (!pathname.startsWith(`${base}/`)) return undefined;
  return pathname.slice(base.length + 1);
}

function normalizeBase(value: string): string {
  const normalized = `/${value}`.replace(/\/{2,}/g, '/').replace(/\/$/, '');
  return normalized || '/';
}

function isExternal(value: string): boolean {
  return /^(?:[a-z]+:)?\/\//i.test(value) || /^(?:data:|mailto:|tel:|#)/i.test(value);
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

async function walk(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(absolute)));
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

async function walkSafe(directory: string): Promise<string[]> {
  try {
    return await walk(directory);
  } catch {
    return [];
  }
}

async function exists(target: string): Promise<boolean> {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}
