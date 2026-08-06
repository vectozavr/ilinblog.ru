import { createHash } from 'node:crypto';
import {
  access,
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import TurndownService from 'turndown';
import { stringify as stringifyYaml } from 'yaml';

type SqlValue = string | number | null;
type SqlRow = SqlValue[];

interface LegacyArticle {
  id: number;
  title: string;
  content: string;
  category: string;
  admission: number;
  legacyDate: string;
  authorId: number;
}

interface RemoteMediaEntry {
  path: string;
  sourceUrl: string;
  fetchedFrom: string;
  mime: string;
  bytes: number;
  sha256: string;
}

interface CaptureFailure {
  url: string;
  reason: string;
}

interface PublicationDefinition {
  id: number;
  title: string;
  year: number;
  kind: string;
  sourceFile: string;
  destinationFile: string;
  coverFile?: string;
  legacyPath?: string;
  legacyResearchId?: number;
}

const archiveRoot = path.resolve(import.meta.dirname, '..');
const legacyRoot = path.resolve(archiveRoot, '..');
const sqlPath = path.join(legacyRoot, 'u0411128_default.sql');
const articlesOutput = path.join(archiveRoot, 'src/content/articles');
const dataOutput = path.join(archiveRoot, 'src/data');
const mediaOutput = path.join(archiveRoot, 'public/archive-media');
const remoteMapPath = path.join(dataOutput, 'remote-media-map.json');
const captureRemote = process.argv.includes('--capture-remote');

// These articles remain untouched in the legacy SQL dump, but are intentionally
// omitted from the public archive at the site owner's request.
const excludedAuthorIds = new Set([7]); // Vlad Sandalov
const excludedArticleIds = new Set([64]); // «Секретная статья»

const publications: PublicationDefinition[] = [
  {
    id: 1,
    title: 'Исследование механики движения мячей',
    year: 2016,
    kind: 'Исследование',
    sourceFile: 'IVAN_ILIN_Mechanics_of_ellastic_and_solid_balls.pdf',
    destinationFile: 'mechanics-of-elastic-and-solid-balls.pdf',
    legacyPath: 'public/pdf/I. E. ILIN - Mechanics of ellastic and solid balls.pdf',
    legacyResearchId: 1,
  },
  {
    id: 2,
    title: 'Температура и методы её измерения',
    year: 2017,
    kind: 'Исследование',
    sourceFile: 'IVAN_ILIN_Methods_of_temperature_measuring.pdf',
    destinationFile: 'methods-of-temperature-measuring.pdf',
    legacyPath: 'public/pdf/I. E. ILIN - Methods of temperature measuring.pdf',
    legacyResearchId: 2,
  },
  {
    id: 3,
    title: 'Броуновское движение',
    year: 2018,
    kind: 'Исследование',
    sourceFile: 'IVAN_ILIN_Fractals_DLA_Brounian_motion.pdf',
    destinationFile: 'fractals-dla-brownian-motion.pdf',
    legacyPath: 'public/pdf/I. E. ILIN - Fractals, DLA and brounian motion.pdf',
    legacyResearchId: 3,
  },
  {
    id: 4,
    title: 'Исследование индукционного метания цилиндрических проводников импульсным магнитным полем',
    year: 2018,
    kind: 'Курсовая работа',
    sourceFile: 'IVAN_ILIN_magnetic_acceleration.pdf',
    destinationFile: 'magnetic-acceleration.pdf',
    coverFile: 'magnetic-acceleration.jpg',
    legacyPath: 'public/pdf/I.E.ILIN_magnetic_acceleration.pdf',
    legacyResearchId: 4,
  },
  {
    id: 5,
    title: 'Измерение спектра квантовой эффективности полупроводникового фотокатода на основе арсенида галлия',
    year: 2019,
    kind: 'Курсовая работа',
    sourceFile: 'IVAN_ILIN_quantum_efficency.pdf',
    destinationFile: 'quantum-efficiency.pdf',
    legacyPath: 'public/pdf/I.E.ILIN_quantum_efficency.pdf',
    legacyResearchId: 5,
  },
  {
    id: 6,
    title: 'Разработка системы автоматизированного тестирования электроники электромагнитного калориметра детектора Belle II',
    year: 2020,
    kind: 'Курсовая работа',
    sourceFile: 'IVAN_ILIN_Budker_Institute_of_Nuclear_Physics.pdf',
    destinationFile: 'belle-ii-electronics-testing.pdf',
    coverFile: 'belle-ii-electronics-testing.jpg',
  },
  {
    id: 7,
    title: 'Ускорение алгоритма генерации русскоязычной речи',
    year: 2021,
    kind: 'Выпускная квалификационная работа',
    sourceFile: 'IVAN_ILIN_WaveGlow_acceleration.pdf',
    destinationFile: 'waveglow-acceleration.pdf',
    coverFile: 'waveglow-acceleration.jpg',
  },
];

const publicationDestinationByLegacyPath = new Map(
  publications.flatMap((publication) => publication.legacyPath
    ? [[publication.legacyPath, `archive-media/publications/${publication.destinationFile}`] as const]
    : []),
);

const missingPdfs = [
  'public/pdf/IYPT_2020_Problems.pdf',
];

const missingAvatars = [
  'public/img/users_avatars/kbtpAsXmFN.jpg',
  'public/img/users_avatars/dFzd5ZUv-r.jpg',
  'public/img/users_avatars/7dbPZZTYxV.jpg',
  'public/img/users_avatars/UTAPfmK9le.jpg',
  'public/img/users_avatars/IdALYnmx4f.jpg',
];

const remoteFallbacks: Record<string, string> = {
  'https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/WeierstrassFunction.svg/795px-WeierstrassFunction.svg.png':
    'https://upload.wikimedia.org/wikipedia/commons/6/60/WeierstrassFunction.svg',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/KochFlake.svg/362px-KochFlake.svg.png':
    'https://upload.wikimedia.org/wikipedia/commons/d/d9/KochFlake.svg',
};

const transliteration: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
});

async function main(): Promise<void> {
  await Promise.all([
    mkdir(articlesOutput, { recursive: true }),
    mkdir(dataOutput, { recursive: true }),
    mkdir(mediaOutput, { recursive: true }),
  ]);

  const sql = (await readFile(sqlPath, 'utf8')).replace(/^\uFEFF/, '');
  const articleRows = readSqlRows(sql, 'articles');
  const imageRows = readSqlRows(sql, 'article_images');
  const userRows = readSqlRows(sql, 'users');
  const avatarRows = readSqlRows(sql, 'users_photo_avatar');
  const newsRows = readSqlRows(sql, 'news');
  const researchRows = readSqlRows(sql, 'research');
  const sectionRows = readSqlRows(sql, 'sections');

  const allArticles = articleRows.map(toArticle);
  const sourcePublished = allArticles.filter((article) => article.admission === 1);
  const isExcluded = (article: LegacyArticle): boolean =>
    excludedAuthorIds.has(article.authorId) || excludedArticleIds.has(article.id);
  const excludedPublished = sourcePublished.filter(isExcluded);
  const published = sourcePublished.filter((article) => !isExcluded(article));
  const drafts = allArticles.filter((article) => article.admission !== 1);
  if (sourcePublished.length !== 21) {
    throw new Error(`Expected 21 published articles in the source dump, found ${sourcePublished.length}`);
  }
  if (excludedPublished.length !== 3) {
    throw new Error(`Expected 3 explicitly excluded published articles, found ${excludedPublished.length}`);
  }

  const viewCounts = new Map<number, number>();
  let totalViewRows = 0;
  forEachSqlRow(sql, 'article_views', (row) => {
    totalViewRows += 1;
    const articleId = numberValue(row[4]);
    viewCounts.set(articleId, (viewCounts.get(articleId) ?? 0) + 1);
  });

  const users = new Map(
    userRows.map((row) => {
      const id = numberValue(row[0]);
      return [
        id,
        {
          id,
          name: `${stringValue(row[2])} ${stringValue(row[3])}`.trim(),
          status: id === 1 ? '' : stripHtml(removeObsoleteEmailReferences(stringValue(row[5]))),
          about: prepareAuthorAbout(id, stripHtml(stringValue(row[6]))),
        },
      ] as const;
    }),
  );

  const localMediaMap = await copyFirstPartyMedia();
  const articleSlugs = makeUniqueSlugs(published.map((article) => ({ id: article.id, value: article.title })));
  const categorySlugs = makeUniqueSlugs(
    [...new Set(published.map((article) => article.category))].map((value, index) => ({ id: index, value })),
  );
  const categorySlugByName = new Map(
    [...new Set(published.map((article) => article.category))].map((name, index) => [name, categorySlugs.get(index) ?? `category-${index}`]),
  );

  const firstImages = new Map<number, string>();
  for (const row of imageRows.sort((left, right) => numberValue(left[0]) - numberValue(right[0]))) {
    const articleId = numberValue(row[2]);
    if (!firstImages.has(articleId)) firstImages.set(articleId, stringValue(row[1]));
  }

  const remoteUrls = collectRemoteImageUrls(
    published,
    firstImages,
    researchRows,
    avatarRows,
  );
  let remoteMap = await readRemoteMap();
  const captureFailures: CaptureFailure[] = [];
  if (captureRemote) {
    const captured = await captureRemoteMedia(remoteUrls, remoteMap);
    remoteMap = captured.map;
    captureFailures.push(...captured.failures);
  }
  await writeJson(remoteMapPath, sortRecord(remoteMap));

  const rewrite = (value: string, mode: 'body' | 'data'): string =>
    rewriteUrl(value, mode, articleSlugs, localMediaMap, remoteMap);

  await removeGeneratedMarkdown();
  const legacyUrlMap: Record<string, string> = {};

  for (const article of published) {
    const slug = articleSlugs.get(article.id);
    if (!slug) throw new Error(`No slug generated for article ${article.id}`);

    const archiveArticle = applyArchiveEditorialOverrides(article);
    const publicArticleContent = removeObsoleteEmailReferences(archiveArticle.content);
    const archiveAuthorId = article.id === 9 ? 1 : article.authorId;
    const author = users.get(archiveAuthorId)?.name || `Автор #${archiveAuthorId}`;
    const publishedAt = normalizeDate(article.legacyDate);
    const previewSource = firstImages.get(article.id);
    const previewImage = previewSource ? rewrite(previewSource, 'data') : null;
    const bodyWithUrls = rewriteContentAttributes(publicArticleContent, rewrite);
    const body = legacyContentToMarkdown(bodyWithUrls);
    const escapedMathCommand = findDoubledMathCommand(body);
    if (escapedMathCommand) {
      throw new Error(
        `Article ${article.id} contains an escaped TeX command after migration: ${escapedMathCommand}`,
      );
    }
    const frontmatter = {
      title: archiveArticle.title,
      slug,
      legacyId: article.id,
      publishedAt,
      updatedAt: null,
      legacyPublishedAt: article.legacyDate,
      category: article.category,
      categorySlug: categorySlugByName.get(article.category) ?? slugify(article.category),
      tags: [],
      originalUrl: `/article.php?id_article=${article.id}`,
      historicalViews: viewCounts.get(article.id) ?? 0,
      draft: false,
      language: detectLanguage(publicArticleContent),
      authorId: archiveAuthorId,
      author,
      previewImage,
      description: makeDescription(publicArticleContent),
    };

    const serializedFrontmatter = stringifyYaml(frontmatter, { lineWidth: 0 }).replace(
      /^legacyPublishedAt:.*$/m,
      `legacyPublishedAt: ${JSON.stringify(article.legacyDate)}`,
    );
    const markdown = `---\n${serializedFrontmatter}---\n\n${body.trim()}\n`;
    await writeFile(path.join(articlesOutput, `${slug}.md`), markdown, 'utf8');

    const destination = `/articles/${slug}/`;
    legacyUrlMap[`/article.php?id_article=${article.id}`] = destination;
    legacyUrlMap[`/article.php?article_id=${article.id}`] = destination;
  }

  const categories = [...categorySlugByName.entries()]
    .map(([name, slug]) => ({
      name,
      slug,
      count: published.filter((article) => article.category === name).length,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, 'ru'));

  const researchRowsById = new Map(
    researchRows.map((row) => [numberValue(row[0]), row] as const),
  );
  const research = await Promise.all(
    publications.map(async (publication) => {
      const sourcePath = `publications/${publication.sourceFile}`;
      const link = localMediaMap.get(sourcePath);
      if (!link) throw new Error(`Publication was not copied: ${sourcePath}`);

      const legacyRow = publication.legacyResearchId === undefined
        ? undefined
        : researchRowsById.get(publication.legacyResearchId);
      const generatedCover = publication.coverFile
        ? localMediaMap.get(`publications/covers/${publication.coverFile}`)
        : undefined;
      const rewrittenCover = generatedCover ?? (legacyRow ? rewrite(stringValue(legacyRow[3]), 'data') : null);
      return {
        id: publication.id,
        title: publication.title,
        year: publication.year,
        kind: publication.kind,
        cover: rewrittenCover && !/^(?:https?:)?\/\//i.test(rewrittenCover) ? rewrittenCover : null,
        link,
        available: await exists(path.join(archiveRoot, 'public', link)),
      };
    }),
  );

  const legacySiteData = {
    news: newsRows.map((row) => ({
      id: numberValue(row[0]),
      title: stripHtml(stringValue(row[1])),
      content: stripHtml(stringValue(row[2])),
      date: stringValue(row[3]),
    })),
    research,
    authors: [...users.values()],
    sourceSections: sectionRows.map((row) => stringValue(row[1])),
    categories,
  };

  const mediaAudit = await buildMediaManifest(
    published,
    firstImages,
    localMediaMap,
    remoteUrls,
    remoteMap,
    captureFailures,
  );

  const publishedIds = new Set(published.map((article) => article.id));
  const orphanViews = [...viewCounts.entries()]
    .filter(([id]) => !publishedIds.has(id) && !allArticles.some((article) => article.id === id))
    .reduce((sum, [, count]) => sum + count, 0);
  const migrationReport = {
    source: '../u0411128_default.sql',
    articlesFound: allArticles.length,
    publishedArticles: sourcePublished.length,
    migratedArticles: published.length,
    excludedPublishedArticles: excludedPublished.map((article) => ({
      id: article.id,
      title: article.title,
      authorId: article.authorId,
      author: users.get(article.authorId)?.name ?? `Автор #${article.authorId}`,
      reason: excludedArticleIds.has(article.id)
        ? 'Article excluded from the public archive at the site owner request'
        : 'Author excluded from the public archive at the site owner request',
    })),
    omittedDrafts: drafts.map((article) => ({ id: article.id, title: article.title })),
    viewRowsFound: totalViewRows,
    publishedHistoricalViews: published.reduce((sum, article) => sum + (viewCounts.get(article.id) ?? 0), 0),
    orphanViewRows: orphanViews,
    generatedSlugs: Object.fromEntries(
      published.map((article) => [String(article.id), articleSlugs.get(article.id)]),
    ),
    publicationSource: '../publications',
    publicationPdfs: publications.map((publication) => ({
      id: publication.id,
      title: publication.title,
      year: publication.year,
      source: publication.sourceFile,
      destination: `archive-media/publications/${publication.destinationFile}`,
      cover: publication.coverFile
        ? `archive-media/publications/covers/${publication.coverFile}`
        : null,
      recoveredLegacyPath: publication.legacyPath ?? null,
    })),
    missingPdfs,
    missingAvatars,
    remoteMedia: {
      discovered: remoteUrls.size,
      captured: [...remoteUrls].filter((url) => remoteMap[normalizeRemoteUrl(url)]).length,
      unresolved: [...remoteUrls]
        .map(normalizeRemoteUrl)
        .filter((url) => !remoteMap[url]),
      failures: captureFailures,
      documentedSubstitutions: Object.entries(remoteFallbacks).map(([from, to]) => ({ from, to })),
    },
    intentionallyExcluded: [
      'published articles by Vlad Sandalov (legacy IDs 61 and 66)',
      '“Секретная статья” (legacy ID 64)',
      'English bio, legacy status, social-network, course-promotion and work-history blocks from the primary author profile',
      'obsolete i@ilinblog.ru email references',
      'comments',
      'credentials and sessions',
      'raw IP/referrer view logs',
      'admin/editor functionality',
      'advertising and analytics',
      'dynamic view counter',
    ],
  };

  await Promise.all([
    writeJson(path.join(dataOutput, 'legacy-url-map.json'), sortRecord(legacyUrlMap)),
    writeJson(path.join(dataOutput, 'legacy-site-data.json'), legacySiteData),
    writeJson(path.join(dataOutput, 'media-manifest.json'), mediaAudit),
    writeJson(path.join(dataOutput, 'migration-report.json'), migrationReport),
  ]);

  console.log(
    `Migrated ${published.length}/${sourcePublished.length} published articles ` +
      `(${allArticles.length} total source records), counted ${totalViewRows} views, ` +
      `copied ${localMediaMap.size} first-party media files, ` +
      `captured ${migrationReport.remoteMedia.captured}/${remoteUrls.size} remote images.`,
  );
}

function toArticle(row: SqlRow): LegacyArticle {
  return {
    id: numberValue(row[0]),
    title: stringValue(row[1]),
    content: stringValue(row[2]),
    category: stringValue(row[3]),
    admission: numberValue(row[4]),
    legacyDate: stringValue(row[5]),
    authorId: numberValue(row[6]),
  };
}

function applyArchiveEditorialOverrides(article: LegacyArticle): LegacyArticle {
  if (article.id !== 24) return article;

  const developmentStart = article.content.search(
    /<p\s+style=["']color:blue; font-weight: bolder;["']>/i,
  );
  if (developmentStart < 0) {
    throw new Error('Could not find the preserved development-history section in article 24');
  }

  const historicalAuthorNote = [
    '<p>',
    'На старой версии сайта я приглашал читателей стать авторами: предлагал написать мне на электронную почту, рассказать о себе и указать темы будущих статей. После этого я создавал авторский аккаунт и разрешал публиковать материалы на сайте.',
    '</p>\n',
  ].join('');

  return {
    ...article,
    title: 'Как развивался ilinblog',
    content: `${historicalAuthorNote}${article.content.slice(developmentStart)}`,
  };
}

function prepareAuthorAbout(authorId: number, about: string): string {
  if (authorId !== 1) return about;

  const socialStart = about.indexOf('Social:');
  if (socialStart < 0 || !about.includes('Work:', socialStart)) {
    throw new Error('Could not find the removable social/work blocks in the primary author profile');
  }

  const publicBio = about.slice(0, socialStart);
  const russianBioStart = publicBio.indexOf(
    'Студент Физического Факультета Новосибирского Государственного Университета.',
  );
  if (russianBioStart < 0) {
    throw new Error('Could not find the Russian biography in the primary author profile');
  }

  return publicBio
    .slice(russianBioStart)
    .replace(/\s+,/g, ',')
    .replace(/\s+\./g, '.')
    .trim();
}

function removeObsoleteEmailReferences(value: string): string {
  return value
    .replace(
      /<a\b[^>]*href=["']mailto:i@ilinblog\.ru["'][^>]*>[\s\S]*?<\/a>/gi,
      '',
    )
    .replace(/mailto:i@ilinblog\.ru/gi, '')
    .replace(/i@ilinblog\.ru/gi, '')
    .replace(/(?:For inquiries please email:|Почта:)\s*(?=(?:<[^>]+>)*\s*(?:\r?\n|$))/gim, '')
    .replace(/<(b|strong)>\s*<\/\1>/gi, '')
    .replace(/[ \t]+(?=\r?\n)/g, '')
    .replace(/(?:\r?\n){3,}/g, '\n\n')
    .trim();
}

function readSqlRows(sql: string, table: string): SqlRow[] {
  const rows: SqlRow[] = [];
  forEachSqlRow(sql, table, (row) => rows.push(row));
  return rows;
}

function forEachSqlRow(sql: string, table: string, callback: (row: SqlRow) => void): void {
  const marker = `INSERT INTO \`${table}\` VALUES `;
  let searchFrom = 0;
  let markerIndex = -1;

  while ((markerIndex = sql.indexOf(marker, searchFrom)) >= 0) {
    const valuesStart = markerIndex + marker.length;
    const valuesEnd = sql.indexOf(';\n', valuesStart);
    if (valuesEnd < 0) throw new Error(`Unterminated INSERT block for ${table}`);
    parseValues(sql.slice(valuesStart, valuesEnd), callback);
    searchFrom = valuesEnd + 2;
  }
}

function parseValues(input: string, callback: (row: SqlRow) => void): void {
  let row: SqlRow | undefined;
  let token = '';
  let quoted = false;
  let inString = false;

  const pushValue = (): void => {
    if (!row) return;
    if (quoted) row.push(token);
    else if (token.trim().toUpperCase() === 'NULL') row.push(null);
    else row.push(Number(token.trim()));
    token = '';
    quoted = false;
  };

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index] ?? '';
    if (inString) {
      if (character === '\\') {
        const escaped = input[index + 1] ?? '';
        index += 1;
        token += ({ n: '\n', r: '\r', t: '\t', b: '\b', '0': '\0', Z: '\x1a' } as Record<string, string>)[escaped] ?? escaped;
      } else if (character === "'") {
        if (input[index + 1] === "'") {
          token += "'";
          index += 1;
        } else {
          inString = false;
        }
      } else {
        token += character;
      }
      continue;
    }

    if (character === "'") {
      inString = true;
      quoted = true;
    } else if (character === '(') {
      row = [];
    } else if (character === ',' && row) {
      pushValue();
    } else if (character === ')' && row) {
      pushValue();
      callback(row);
      row = undefined;
    } else if (row && !(token === '' && /\s/.test(character))) {
      token += character;
    }
  }
}

function stringValue(value: SqlValue | undefined): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function numberValue(value: SqlValue | undefined): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) throw new Error(`Expected a number, got ${String(value)}`);
  return numeric;
}

function normalizeDate(value: string): string {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const legacy = value.match(/^(\d{2})-(\d{2})-(\d{4})(?:\s+в\s+\d{2}:\d{2})?$/u);
  const result = iso
    ? `${iso[1]}-${iso[2]}-${iso[3]}`
    : legacy
      ? `${legacy[3]}-${legacy[2]}-${legacy[1]}`
      : undefined;
  if (!result || Number.isNaN(Date.parse(`${result}T00:00:00Z`))) {
    throw new Error(`Unsupported article date: ${value}`);
  }
  return result;
}

function slugify(value: string): string {
  const transliterated = [...value.toLowerCase().normalize('NFKD')]
    .map((character) => transliteration[character] ?? character)
    .join('')
    .replace(/[\u0300-\u036f]/g, '');
  return transliterated.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'article';
}

function makeUniqueSlugs(items: Array<{ id: number; value: string }>): Map<number, string> {
  const result = new Map<number, string>();
  const used = new Set<string>();
  for (const item of items) {
    const base = slugify(item.value);
    let slug = base;
    if (used.has(slug)) slug = `${base}-${item.id}`;
    used.add(slug);
    result.set(item.id, slug);
  }
  return result;
}

function stripHtml(value: string): string {
  return decodeEntities(
    value
      .replace(/\r\n?/g, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|h[1-6])>/gi, '\n')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  };
  return value
    .replace(/&([a-z]+);/gi, (match, name: string) => named[name.toLowerCase()] ?? match)
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function makeDescription(content: string): string {
  const text = stripHtml(content).replace(/\s+/g, ' ').trim();
  if (text.length <= 220) return text;
  const shortened = text.slice(0, 217).replace(/\s+\S*$/, '').trim();
  return `${shortened || text.slice(0, 217).trim()}…`;
}

function detectLanguage(content: string): 'ru' | 'en' {
  const cyrillic = (content.match(/[а-яё]/gi) ?? []).length;
  const latin = (content.match(/[a-z]/gi) ?? []).length;
  return latin > cyrillic * 1.8 ? 'en' : 'ru';
}

function rewriteContentAttributes(
  content: string,
  rewrite: (value: string, mode: 'body' | 'data') => string,
): string {
  return content
    .replace(
      /(\b(?:src|href)\s*=\s*)(["'])([\s\S]*?)\2/gi,
      (_, prefix: string, quote: string, value: string) =>
        `${prefix}${quote}${rewrite(value, 'body')}${quote}`,
    )
    .replace(
      /(\b(?:src|href)\s*=\s*)(?!["'])([^\s>]+)/gi,
      (_, prefix: string, value: string) => `${prefix}${rewrite(value, 'body')}`,
    );
}

function rewriteUrl(
  input: string,
  mode: 'body' | 'data',
  articleSlugs: Map<number, string>,
  localMediaMap: Map<string, string>,
  remoteMap: Record<string, RemoteMediaEntry>,
): string {
  const trimmed = input.trim().replace(/&amp;/g, '&');
  const articleMatch = trimmed.match(
    /(?:https?:\/\/(?:www\.)?ilinblog\.ru\/)?\/?article\.php\?[^#"']*?(?:id_article|article_id)=(\d+)/i,
  );
  if (articleMatch) {
    const slug = articleSlugs.get(Number(articleMatch[1]));
    if (slug) return mode === 'body' ? `../${slug}/` : `articles/${slug}/`;
  }

  const localPath = normalizeLegacyLocalPath(trimmed);
  if (localPath) {
    const mapped = localMediaMap.get(localPath);
    if (mapped) return mode === 'body' ? `/${mapped}` : mapped;

    const recoveredPublication = publicationDestinationByLegacyPath.get(localPath);
    if (recoveredPublication) {
      return mode === 'body' ? `/${recoveredPublication}` : recoveredPublication;
    }

    if (localPath.startsWith('public/pdf/')) {
      return `https://ilinblog.ru/${encodePath(localPath)}`;
    }

    if (localPath.startsWith('public/')) {
      return `https://ilinblog.ru/${encodePath(localPath)}`;
    }
  }

  if (/^(?:https?:)?\/\//i.test(trimmed)) {
    const normalized = normalizeRemoteUrl(trimmed);
    const captured = remoteMap[normalized];
    if (captured) return mode === 'body' ? `/${captured.path}` : captured.path;
    return normalized;
  }

  return trimmed;
}

function normalizeLegacyLocalPath(value: string): string | undefined {
  let candidate = value.trim().replace(/\\/g, '/');
  if (/^https?:\/\/(?:www\.)?ilinblog\.ru\//i.test(candidate)) {
    try {
      candidate = new URL(candidate).pathname;
    } catch {
      candidate = candidate.replace(/^https?:\/\/(?:www\.)?ilinblog\.ru\//i, '');
    }
  } else if (/^(?:https?:)?\/\//i.test(candidate)) {
    return undefined;
  }

  candidate = candidate.replace(/^\/+/, '').split(/[?#]/, 1)[0] ?? '';
  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    // Keep the original spelling when legacy percent-encoding is malformed.
  }
  return candidate.startsWith('public/') ? candidate : undefined;
}

function encodePath(value: string): string {
  return value.split('/').map((segment) => encodeURIComponent(segment)).join('/');
}

function normalizeRemoteUrl(value: string): string {
  const candidate = value.trim().startsWith('//') ? `https:${value.trim()}` : value.trim();
  try {
    const url = new URL(candidate);
    url.hash = '';
    return url.toString();
  } catch {
    return candidate;
  }
}

function legacyContentToMarkdown(content: string): string {
  const blocks: string[] = [];
  const maths: Array<{ display: boolean; source: string }> = [];
  let working = content.replace(/\r\n?/g, '\n');

  const protectMath = (source: string, display: boolean): string => {
    const token = `LEGACYMATHTOKEN${maths.length}END`;
    maths.push({ display, source: normalizeMathSource(source) });
    return token;
  };

  working = working.replace(/<pre\b[\s\S]*?<\/pre>/gi, (source) => {
    const token = `LEGACYBLOCKTOKEN${blocks.length}END`;
    blocks.push(source.trim());
    return token;
  });

  working = working.replace(/<iframe\b[\s\S]*?<\/iframe>/gi, (source) => {
    const token = `LEGACYBLOCKTOKEN${blocks.length}END`;
    blocks.push(normalizeIframe(source));
    return token;
  });

  // Protect TeX before Turndown. Otherwise Markdown escaping turns `\frac`
  // into `\\frac`, brackets into `\[` and valid MathJax source into invalid KaTeX.
  working = working.replace(/\$\$([\s\S]*?)\$\$/g, (_, source: string) => protectMath(source, true));
  working = working.replace(
    /\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)/g,
    (_, displaySource: string | undefined, inlineSource: string | undefined) =>
      protectMath(displaySource ?? inlineSource ?? '', displaySource !== undefined),
  );

  working = working
    .replace(/<h1(\s[^>]*)?>/gi, '<h2$1>')
    .replace(/<\/h1>/gi, '</h2>')
    .replace(/\n/g, '<br>\n');

  const turndown = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '_',
    strongDelimiter: '**',
  });
  let markdown = turndown.turndown(working)
    .replace(/^# /gm, '## ')
    .replace(/\n{4,}/g, '\n\n\n');

  markdown = markdown.replace(/LEGACYMATHTOKEN(\d+)END/g, (_, index: string) => {
    const math = maths[Number(index)];
    if (!math) return '';
    return math.display ? `\n\n$$\n${math.source.trim()}\n$$\n\n` : `$${math.source.trim()}$`;
  });

  markdown = markdown.replace(/LEGACYBLOCKTOKEN(\d+)END/g, (_, index: string) => {
    return `\n\n${blocks[Number(index)] ?? ''}\n\n`;
  });

  return markdown.replace(/\n{4,}/g, '\n\n\n').trim();
}

function normalizeMathSource(source: string): string {
  return decodeEntities(source)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();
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

function normalizeIframe(source: string): string {
  let iframe = source.replace(/src=(["'])\/\//i, 'src=$1https://');
  if (!/\bloading=/i.test(iframe)) iframe = iframe.replace(/<iframe/i, '<iframe loading="lazy"');
  if (!/\btitle=/i.test(iframe)) {
    iframe = iframe.replace(/<iframe/i, '<iframe title="Встроенное видео из оригинальной статьи"');
  }
  return `<div class="legacy-embed">${iframe}</div>`;
}

async function copyFirstPartyMedia(): Promise<Map<string, string>> {
  const result = new Map<string, string>();

  const copyMapped = async (
    sourceRelative: string,
    destinationRelative: string,
    correctImageExtension = false,
  ): Promise<void> => {
    const source = path.join(legacyRoot, sourceRelative);
    let destination = destinationRelative;
    if (correctImageExtension) {
      const bytes = await readFile(source);
      const detected = detectImageExtension(bytes);
      if (detected) {
        destination = destinationRelative.replace(/\.[^.\/]+$/, detected);
      }
    }
    const absoluteDestination = path.join(archiveRoot, 'public', destination);
    await mkdir(path.dirname(absoluteDestination), { recursive: true });
    await copyFile(source, absoluteDestination);
    result.set(sourceRelative.split(path.sep).join('/'), destination.split(path.sep).join('/'));
  };

  for (const file of await walkFiles(path.join(legacyRoot, 'public/img/articles_img'))) {
    if (path.basename(file).startsWith('.')) continue;
    const sourceRelative = path.relative(legacyRoot, file);
    await copyMapped(
      sourceRelative,
      `archive-media/thumbnails/${path.basename(file)}`,
      true,
    );
  }

  for (const file of await walkFiles(path.join(legacyRoot, 'public/gifs'))) {
    const sourceRelative = path.relative(legacyRoot, file);
    const gifRelative = path.relative(path.join(legacyRoot, 'public/gifs'), file);
    await copyMapped(sourceRelative, `archive-media/articles/gifs/${gifRelative}`);
  }

  for (const name of ['checked.png', 'header.jpeg', 'men.png', 'pageicone-16x16.png']) {
    await copyMapped(`public/img/${name}`, `archive-media/site/${name}`);
  }

  for (const file of await walkFiles(path.join(legacyRoot, 'public/fonts'))) {
    await copyMapped(path.relative(legacyRoot, file), `archive-media/site/fonts/${path.basename(file)}`);
  }

  for (const name of ['header.mp4', 'header.webm']) {
    await copyMapped(`video/${name}`, `archive-media/site/video/${name}`);
  }

  for (const file of await walkFiles(path.join(legacyRoot, 'public/rars'))) {
    const sourceRelative = path.relative(legacyRoot, file);
    const downloadRelative = path.relative(path.join(legacyRoot, 'public/rars'), file);
    await copyMapped(sourceRelative, `archive-media/downloads/${downloadRelative}`);
  }

  for (const publication of publications) {
    await copyMapped(
      `publications/${publication.sourceFile}`,
      `archive-media/publications/${publication.destinationFile}`,
    );
    if (publication.coverFile) {
      await copyMapped(
        `publications/covers/${publication.coverFile}`,
        `archive-media/publications/covers/${publication.coverFile}`,
      );
    }
  }

  return result;
}

function detectImageExtension(bytes: Buffer): '.jpg' | '.png' | '.gif' | '.webp' | '.svg' | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return '.jpg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (bytes.subarray(0, 4).toString('ascii') === 'GIF8') return '.gif';
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  const start = bytes.subarray(0, 300).toString('utf8').trimStart();
  if (start.startsWith('<svg') || (start.startsWith('<?xml') && start.includes('<svg'))) return '.svg';
  return undefined;
}

function collectRemoteImageUrls(
  articles: LegacyArticle[],
  firstImages: Map<number, string>,
  researchRows: SqlRow[],
  avatarRows: SqlRow[],
): Set<string> {
  const urls = new Set<string>();
  const add = (value: string): void => {
    if (normalizeLegacyLocalPath(value)) return;
    if (/^(?:https?:)?\/\//i.test(value.trim())) urls.add(normalizeRemoteUrl(value));
  };

  for (const article of articles) {
    for (const match of article.content.matchAll(/<img\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1/gi)) {
      add(match[2] ?? '');
    }
    for (const match of article.content.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>\s*<img\b/gi)) {
      add(match[2] ?? '');
    }
    add(firstImages.get(article.id) ?? '');
  }
  for (const row of researchRows) add(stringValue(row[3]));
  for (const row of avatarRows) add(stringValue(row[1]));
  return urls;
}

async function readRemoteMap(): Promise<Record<string, RemoteMediaEntry>> {
  try {
    const parsed = JSON.parse(await readFile(remoteMapPath, 'utf8')) as Record<string, RemoteMediaEntry>;
    const usable: Record<string, RemoteMediaEntry> = {};
    for (const [url, entry] of Object.entries(parsed)) {
      if (entry?.path && (await exists(path.join(archiveRoot, 'public', entry.path)))) usable[url] = entry;
    }
    return usable;
  } catch {
    return {};
  }
}

async function captureRemoteMedia(
  urls: Set<string>,
  existing: Record<string, RemoteMediaEntry>,
): Promise<{ map: Record<string, RemoteMediaEntry>; failures: CaptureFailure[] }> {
  const map = { ...existing };
  const pending = [...urls].map(normalizeRemoteUrl).filter((url) => !map[url]);
  const failures: CaptureFailure[] = [];
  let cursor = 0;

  await mkdir(path.join(mediaOutput, 'remote/articles'), { recursive: true });
  const workers = Array.from({ length: Math.min(12, Math.max(1, pending.length)) }, async () => {
    while (cursor < pending.length) {
      const url = pending[cursor];
      cursor += 1;
      if (!url) continue;
      try {
        map[url] = await downloadRemoteImage(url);
      } catch (error) {
        failures.push({ url, reason: error instanceof Error ? error.message : String(error) });
      }
    }
  });
  await Promise.all(workers);
  return { map, failures: failures.sort((left, right) => left.url.localeCompare(right.url)) };
}

async function downloadRemoteImage(originalUrl: string): Promise<RemoteMediaEntry> {
  const candidates = [originalUrl, remoteFallbacks[originalUrl]].filter((value): value is string => Boolean(value));
  let lastReason = 'download failed';

  for (const candidate of candidates) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetch(candidate, {
          redirect: 'follow',
          signal: AbortSignal.timeout(15_000),
          headers: {
            Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8,*/*;q=0.5',
            'User-Agent': 'IlinBlogArchiveMigration/1.0 (+https://ivanilin.org)',
          },
        });
        if (!response.ok) {
          lastReason = `HTTP ${response.status} from ${candidate}`;
          if ((response.status === 429 || response.status >= 500) && attempt === 0) {
            await delay(500);
            continue;
          }
          break;
        }

        const bytes = Buffer.from(await response.arrayBuffer());
        const extension = detectImageExtension(bytes);
        if (!extension) throw new Error(`Response is not a recognized image (${candidate})`);
        const hash = createHash('sha256').update(bytes).digest('hex');
        const fileName = `${createHash('sha256').update(originalUrl).digest('hex').slice(0, 20)}${extension}`;
        const relativePath = `archive-media/remote/articles/${fileName}`;
        await writeFile(path.join(archiveRoot, 'public', relativePath), bytes);
        return {
          path: relativePath,
          sourceUrl: originalUrl,
          fetchedFrom: candidate,
          mime: mimeForExtension(extension),
          bytes: bytes.length,
          sha256: hash,
        };
      } catch (error) {
        lastReason = error instanceof Error ? error.message : String(error);
        if (attempt === 0) {
          await delay(500);
          continue;
        }
      }
    }
  }
  throw new Error(lastReason);
}

function mimeForExtension(extension: string): string {
  return ({ '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' } as Record<string, string>)[extension] ?? 'application/octet-stream';
}

async function buildMediaManifest(
  articles: LegacyArticle[],
  firstImages: Map<number, string>,
  localMediaMap: Map<string, string>,
  remoteUrls: Set<string>,
  remoteMap: Record<string, RemoteMediaEntry>,
  captureFailures: CaptureFailure[],
): Promise<Record<string, unknown>> {
  const usedByArticles = new Set<string>();
  const addLocal = (value: string): void => {
    const local = normalizeLegacyLocalPath(value);
    if (!local) return;
    if (localMediaMap.has(local)) {
      usedByArticles.add(local);
      return;
    }

    const publication = publications.find((item) => item.legacyPath === local);
    if (publication) usedByArticles.add(`publications/${publication.sourceFile}`);
  };

  for (const article of articles) {
    addLocal(firstImages.get(article.id) ?? '');
    for (const match of article.content.matchAll(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/gi)) {
      addLocal(match[2] ?? '');
    }
  }

  const layoutResources = new Set([
    'public/img/header.jpeg',
    'public/img/pageicone-16x16.png',
    'public/img/men.png',
    'public/img/checked.png',
    'public/fonts/Anders.ttf',
    'public/fonts/FontAwesome.otf',
    'public/fonts/fontawesome-webfont.eot',
    'public/fonts/fontawesome-webfont.svg',
    'public/fonts/fontawesome-webfont.ttf',
    'public/fonts/fontawesome-webfont.woff',
    'public/fonts/fontawesome-webfont.woff2',
    'video/header.mp4',
    'video/header.webm',
    ...publications.map((publication) => `publications/${publication.sourceFile}`),
    ...publications.flatMap((publication) => publication.coverFile
      ? [`publications/covers/${publication.coverFile}`]
      : []),
  ]);
  const allSources = [...localMediaMap.keys()].sort();
  const unused = allSources.filter((source) => !usedByArticles.has(source) && !layoutResources.has(source));
  const extensionCorrections = allSources
    .map((source) => ({ source, destination: localMediaMap.get(source) ?? '' }))
    .filter(({ source, destination }) =>
      source.startsWith('public/img/articles_img/') &&
      path.extname(source).toLowerCase() !== path.extname(destination).toLowerCase(),
    );
  let totalBytes = 0;
  for (const source of allSources) totalBytes += (await stat(path.join(legacyRoot, source))).size;

  const unresolved = [...remoteUrls]
    .map(normalizeRemoteUrl)
    .filter((url) => !remoteMap[url])
    .sort();

  return {
    firstParty: {
      filesFound: allSources.length,
      totalBytes,
      imagesFound: allSources.filter((source) =>
        source.startsWith('public/img/') ||
        source.startsWith('public/gifs/') ||
        source.startsWith('publications/covers/'),
      ).length,
      articleBodyAndCoverFilesUsed: usedByArticles.size,
      articleBodyAndCoverFiles: [...usedByArticles].sort(),
      layoutResourcesPreserved: [...layoutResources].sort(),
      unusedFiles: unused,
      unusedCount: unused.length,
      extensionCorrections,
      sourceToArchivePath: Object.fromEntries(
        [...localMediaMap.entries()].sort(([left], [right]) => left.localeCompare(right)),
      ),
    },
    remote: {
      discovered: remoteUrls.size,
      captured: [...remoteUrls].filter((url) => remoteMap[normalizeRemoteUrl(url)]).length,
      unresolved,
      captureFailures,
      substitutions: Object.entries(remoteFallbacks).map(([original, recoveredFrom]) => ({ original, recoveredFrom })),
    },
    missing: {
      pdfs: missingPdfs,
      avatars: missingAvatars,
    },
    decisions: [
      'Legacy sources remain untouched.',
      'Image bytes are not transcoded; misleading .jpg extensions are corrected only in the archive copy.',
      'All first-party files are copied, including unused uploads and RAR downloads.',
      'Seven author publications are copied without modification and legacy PDF links are rewritten to their static archive paths.',
      'Three missing publication covers are reconstructed from selected pages of the original PDFs in the legacy cover-strip style.',
      'RAR files are preserved but never extracted or executed.',
      'The 29,399 vendor MathJax media files are not copied; formulas render at build time with KaTeX.',
      'Unavailable external media is reported and is never replaced with unrelated imagery.',
    ],
  };
}

async function removeGeneratedMarkdown(): Promise<void> {
  for (const entry of await readdir(articlesOutput, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md')) {
      await rm(path.join(articlesOutput, entry.name));
    }
  }
}

async function walkFiles(directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walkFiles(absolute)));
    else if (entry.isFile() && !entry.name.startsWith('.')) files.push(absolute);
  }
  return files.sort();
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function sortRecord<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([left], [right]) => left.localeCompare(right)));
}

async function exists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function delay(milliseconds: number): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}
