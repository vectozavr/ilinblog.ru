# Historical URL redirect Worker

This Worker runs on `ilinblog.ru/*` and `www.ilinblog.ru/*` in front of the
GitHub Pages origin.

- Known `article.php` URLs receive a permanent 301 redirect to the matching
  static article on `https://ilinblog.ru/`.
- Both historical parameter names, `article_id` and `id_article`, are accepted.
- `www` is canonicalized to the apex domain.
- Current apex-domain URLs are streamed directly from the configured GitHub
  Pages origin with `fetch(request)`.

The mapping mirrors `src/data/legacy-url-map.json`. Verify it with:

```bash
npm run test:redirects
```

Deploy after the Cloudflare zone is active and the proxied DNS records point to
GitHub Pages:

```bash
npm run deploy:redirects
```
