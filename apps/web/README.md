# Web

The `web` workspace renders public pages and posts using the API's anonymous `/api/public/*` endpoints. It has no database connection or authentication server. Requests are uncached and use a ten-second timeout; missing content maps to not-found and other upstream failures reach the app error boundaries.

Follow the repository [Getting Started](../../README.md#getting-started) instructions for installation and environment setup. Run `npm run dev:web` from the repository root to start web at `http://localhost:49100` with the API at `http://localhost:49102`. With an API already running, use `npm --workspace web run dev`. In [the environment template](../../.env.example), `SITE_URL` sets canonical metadata and `API_INTERNAL_ORIGIN` sets the server-only API origin; both are required in production.

The website has two templates, Minimal (the default) and Magazine, implemented under `src/templates/minimal` and `src/templates/magazine`. Each has its own shell, views and `*.tokens.css`. Shared behavior lives in `src/components`. The active template, accent, colour mode, carousel, sidebar and featured layout come from the Admin Appearance settings. Canonical and Open Graph metadata, `/sitemap.xml`, `/robots.txt` and `/rss.xml` use the configured site origin. Indexing follows the deployment restriction (`NEXTPRESS_SEARCH_INDEXING`) and the editable SEO & Discovery settings; the feed is fed by the public API `feed` projection. Private revisions are not public delivery inputs; see the [roadmap](../../docs/roadmap.md) for redesign status.

`npm --workspace web run build` does not require database credentials or an available API. Run workspace checks with:

```sh
npm --workspace web run lint
npm --workspace web run typecheck
npm --workspace web test
```
