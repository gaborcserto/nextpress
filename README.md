# NextPress

NextPress is a self-hosted, headless content management system for blogs, editorial websites, and straightforward content-driven websites. It is an npm and Turborepo monorepo with three applications: an API that owns authentication and content delivery, an Admin interface for editors and site administrators, and a Public Web application that renders published content.

## Screenshots

No screenshots are currently included in the repository. Recommended captures are listed in the [screenshot guide](docs/screenshots/README.md). The guide separates the current Admin and Public Web screens from the Magazine template, which is still planned.

## Features

### Content management

- Create and edit Posts and Pages with rich-text and structured content, metadata, taxonomy, cover media, and hierarchical page URLs.
- Save revisions, preview earlier versions, restore a version as a draft, and publish or unpublish content through the revision workflow.
- Manage drafts and publication times. Due-time visibility is supported; background scheduled publishing is not installed.
- Organize content with categories and tags, and configure nested Header, Footer, and Minimal Sidebar navigation.
- Create Home, Posts, Standard, and Gallery page types. Gallery Pages support ordered media references; parts of their editing and publishing workflow remain in progress.
- Use authenticated Live Preview for eligible unpublished content. Private autosave and recovery remain development/test rehearsal functionality and are disabled in production.

### Media management

- Browse and search the Media Library with filters, sorting, pagination, grid and list views, batch uploads, and metadata editing.
- Upload supported JPEG, PNG, WebP, AVIF, and static or animated GIF images. Eligible images receive private responsive WebP variants.
- Manage PDF documents with validated uploads, authorized downloads, metadata, and reference-aware deletion. PDFs download as attachments; the application does not provide a PDF viewer or malware scanning.
- View images in the shared Admin and Public Web lightbox. Gallery images remain usable as links without JavaScript.
- Virtual folders and advanced image editing are not implemented.

### Administration

- Manage users, roles, profile information, sessions, site settings, menus, and website appearance.
- Use English or Hungarian Admin interface catalogs. OAuth provider configuration is available, though some settings and flows still need completion.

### Public website

- Render published Posts and Pages, nested page paths, category and tag archives, and lexical search.
- Use the current Blog template's Classic, Modern, or Minimal presets with light and dark themes. Magazine is planned as part of the v1.0 template transition and is not yet available.
- Provide canonical and Open Graph metadata, sitemap and robots routes, responsive images, and gallery pages.
- Public content is delivered through anonymous API endpoints. Private revisions are not exposed to public readers.
- Safe video embeds are not implemented. Content itself is single-language even though Admin and Web interfaces have English and Hungarian catalogs.

### API and security

- Keep authentication, authorization, input validation, content services, and database access on the API side. Admin requests are forwarded to the API; Public Web has no database credentials.
- Enforce session, role, ownership, and published-content access checks on the server.
- Provide a development-only OpenAPI document and interactive API reference. API documentation routes are unavailable outside development.

See [Features](docs/features.md) for implemented behavior and limitations, and the [Roadmap](docs/roadmap.md) for planned work.

## Technology stack

| Area                     | Technologies                                         |
| ------------------------ | ---------------------------------------------------- |
| Applications             | Next.js 16, React 19, TypeScript                     |
| API and validation       | Better Auth, Zod 4, OpenAPI                          |
| Data                     | PostgreSQL 18 (local), Prisma 7                      |
| Admin editing and styles | Slate, Tailwind CSS 4, app-owned UI primitives       |
| Public Web styling       | CSS Modules                                          |
| Testing                  | Vitest, React Testing Library, Playwright            |
| Development and quality  | npm workspaces, Turborepo, ESLint, Oxfmt, TypeScript |

Runtime requirements are Node.js 24.x and npm 12.2.2, as specified by [`.nvmrc`](.nvmrc) and the root package manifest. The local Compose database uses PostgreSQL 18.

## Architecture

The API is the authoritative backend and connects to PostgreSQL through Prisma. Admin uses the API for authenticated editorial operations. Public Web makes server-side requests to the API's anonymous published-content endpoints and does not connect directly to the database. The API also owns media metadata and private file storage.

| Workspace                                          | Responsibility                                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [`apps/api`](apps/api/README.md)                   | Authentication, authorization, API routes, validation, content services, media handling, and database access. |
| [`apps/admin`](apps/admin/README.md)               | Authenticated CMS interface for editorial and site administration.                                            |
| [`apps/web`](apps/web/README.md)                   | Public website rendering for published Posts and Pages.                                                       |
| [`packages/db`](packages/db)                       | Prisma schema, migrations, client integration, and seed logic.                                                |
| [`packages/shared`](packages/shared)               | Cross-workspace contracts, content types, and browser-safe schemas.                                           |
| [`packages/media-ui`](packages/media-ui/README.md) | Focused media modal and lightbox primitives used by Admin and Public Web.                                     |
| [`packages/eslint-config`](packages/eslint-config) | Shared ESLint configuration for the Next.js applications.                                                     |

See [Architecture](docs/architecture.md) for data flow, security boundaries, and persistence constraints.

## Getting started

### Prerequisites

- Node.js 24.x and npm 12.2.2.
- Docker with Docker Compose for the standard local PostgreSQL 18 setup.

Run the following commands from the repository root.

1. Clone the repository and install the locked dependencies:

   ```sh
   git clone https://github.com/gaborcserto/nextpress.git
   cd nextpress
   npm ci
   ```

2. On a fresh checkout, copy `.env.example` to `.env` at the repository root and copy each application template to its `.env` file:

   - Root: [`.env.example`](.env.example), for Docker Compose.
   - API: [`apps/api/.env.example`](apps/api/.env.example).
   - Admin: [`apps/admin/.env.example`](apps/admin/.env.example).
   - Public Web: [`apps/web/.env.example`](apps/web/.env.example).
   - Optional local sample content: [`packages/db/.env.example`](packages/db/.env.example).

   Keep real environment files out of Git and preserve existing local configuration when updating a checkout. In `apps/api/.env`, set `DATABASE_URL`, a unique `BETTER_AUTH_SECRET` of at least 32 characters, `ADMIN_EMAIL`, and an `ADMIN_PASSWORD` of at least 15 characters. Generate a secret locally with:

   ```sh
   node -p "require('node:crypto').randomBytes(32).toString('base64url')"
   ```

3. For a **fresh local database only**, choose a new PostgreSQL volume name, set it as `POSTGRES_VOLUME_NAME` in the root `.env`, create the volume, and start PostgreSQL:

   ```sh
   docker volume create nextpress-local
   npm run db:up
   ```

   The API environment template targets the local Compose database. Confirm the selected host, port, database, and schema with `npm run db:target` before database writes. Do not direct setup or migration commands at a database containing data you need to preserve.

   For an existing installation, keep its current environment files and PostgreSQL volume; do not create a replacement volume. Set `DATABASE_URL` to the intended database and confirm the target with `npm run db:target`. Read [Development](docs/development.md) before using a separately provisioned database or its migration role.

4. Generate the Prisma client, apply the committed migrations, and create the administrator:

   ```sh
   npm run prisma:generate
   npm run prisma:deploy
   npm run admin:bootstrap
   ```

   `prisma:deploy` applies the committed migration history; use `prisma:migrate` only when intentionally developing a schema migration. `admin:bootstrap` creates the administrator and required site settings and preserves an existing account password on rerun. Do not reset an existing database to work around a migration error; verify its target and migration role first.

   To add optional sample content to a permitted local development database, copy `packages/db/.env.example` to `packages/db/.env`, set `ALLOW_DEVELOPMENT_CONTENT_SEED=true`, confirm the selected target with `npm run db:target`, then run `npm run db:seed`. The seed command refuses production and non-permitted targets.

5. Start all three applications:

   ```sh
   npm run dev
   ```

   The local URLs are:

   - Admin: <http://localhost:49101>
   - Public Web: <http://localhost:49100>
   - API: <http://localhost:49102>

   The Admin sign-in page is at <http://localhost:49101/auth/sign-in>. A fresh database has no published content until you create and publish it.

See the [Development guide](docs/development.md) for focused startup, database roles, migration safety, checks, and troubleshooting.

## Quality and testing

The project has unit and component tests across the workspaces, opt-in guarded PostgreSQL and browser integration suites, and a Playwright end-to-end suite. TypeScript checks, ESLint, Oxfmt formatting, Prisma validation, and OpenAPI validation are available. Admin and Public Web target WCAG 2.2 AA; automated accessibility checks supplement manual review and do not establish conformance.

GitHub Actions runs affected-workspace validation, CodeQL analysis, and production dependency auditing. Agent-assisted engineering uses repository guidance, focused verification, and human review; see [Agent engineering](docs/agent-engineering.md).

Useful checks from the repository root:

```sh
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run openapi:validate
npm run agents:validate
```

Database-backed integration tests use guarded disposable resources and require their documented setup. See [Development: Checks](docs/development.md#checks) and the [API workspace guide](apps/api/README.md) for scope and commands.

## Documentation

- [Documentation index](docs/README.md): navigate the maintained project guides.
- [Features](docs/features.md): implemented CMS behavior and known limitations.
- [Architecture](docs/architecture.md): application boundaries, data flow, and security constraints.
- [Development](docs/development.md): local setup, database workflow, verification, and troubleshooting.
- [Deployment](docs/deployment.md): self-hosted configuration and operational readiness.
- [Design system](docs/design-system.md): Admin UI ownership, public presets, and accessibility expectations.
- [Roadmap](docs/roadmap.md): v1.0 scope, remaining work, decisions, and release gates.
- [Changelog](docs/changelog.md): concise summary of completed product and platform work.
- [Agent engineering](docs/agent-engineering.md): how repository automation and agent-assisted changes are organized.

Workspace guides: [API](apps/api/README.md), [Admin](apps/admin/README.md), and [Public Web](apps/web/README.md).

## Project status

NextPress is in active development toward v1.0. The API is the most established layer and provides the backend for current workflows. Admin supports core content and site administration, with parts of settings, user, and editorial/media workflows still in progress. Public Web has a working Blog site on the existing presets, while its template redesign and release verification remain unfinished. The [Features](docs/features.md) guide records current limits.

The current public Blog template includes Classic, Modern, and Minimal presets. The v1.0 direction is to replace Classic and Modern with Magazine while retaining Minimal. Magazine and the replacement are planned, not currently available. See the [Roadmap](docs/roadmap.md) for remaining implementation and release requirements.
