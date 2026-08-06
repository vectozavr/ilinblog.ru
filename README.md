# ilinblog.ru static archive

This public repository contains the restored static archive of the former
Russian-language website **ilinblog.ru**. The archive is built with Astro and
is published at [https://ilinblog.ru/](https://ilinblog.ru/).

It contains the migrated public articles, historical metadata, local media and
early research publications. It deliberately does **not** contain the original
PHP application, SQL dump, credentials, account data or comments. Those legacy
sources remain outside this public repository and are not required at runtime.

## Local development

```bash
npm install
npm run dev
```

The default configuration serves the archive from `/`. Environment variables
can override the public origins or temporarily disable indexing; see
`.env.example`.

## Checks and production build

```bash
npm run check
npm run validate
```

`npm run validate` creates the production `dist/` directory and checks article
metadata, dates, local routes and media references.

## Deployment

Pushes to `main` are built and deployed through GitHub Actions and GitHub Pages.
The Pages custom domain is `ilinblog.ru`; GitHub provides the HTTPS certificate
and serves the archive directly, without a reverse proxy or application server.

The static compatibility page at `/article.php` recognizes historical URLs such
as:

```text
/article.php?id_article=63
```

and sends the browser to the corresponding static article. Because GitHub Pages
is a static host, this compatibility mechanism is a client-side redirect rather
than an HTTP 301 response.

## Content migration

The checked-in Markdown and media are already migrated and can be built without
the private legacy snapshot. `scripts/migrate-legacy-content.ts` is retained for
reproducibility, but it requires an external copy of the original SQL dump and
uploads directory and is not used by CI or the deployed site.
