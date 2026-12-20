# NextPress

NextPress is a self-hosted, headless content management system for blogs, editorial websites, and other content-driven sites. The repository contains an API, an Admin interface, and a Public Web application.

## Project status

NextPress is in active development toward v1.0. The Admin interface redesign, its supporting editorial, media and API work, and the public website's two templates, Minimal and Magazine, are implemented. Public acceptance evidence and remaining limitations are recorded in the [roadmap](docs/roadmap.md#public-website-acceptance). See the [roadmap](docs/roadmap.md) for remaining work and release scope.

## Features

### Content management

- Create and publish Posts and Pages with rich content, metadata, categories, tags, and media.
- Manage revisions, publication times, page hierarchies, and nested navigation.
- Preview eligible unpublished content and build gallery pages from the Media Library.

### Media and administration

- Browse, upload, and manage image and PDF assets.
- Manage users, roles, sessions, profiles, site settings, menus, and appearance.
- Use English or Hungarian interfaces in Admin and Public Web.

### Public website

- Render published posts, pages, galleries, category and tag archives, and search results.
- Support responsive images, light and dark themes, and search engine metadata.
- Two templates, Minimal (default) and Magazine, with per-template accent, colour mode and sidebar settings in Admin. The homepage carousel and sections are edited in the Home page editor.
- Public pages include the homepage, posts, articles, standard pages, galleries, category and tag archives, search, and not-found and error pages.

### API and security

- Provide authenticated editorial APIs and public endpoints for published content.
- Enforce authentication, roles, ownership, and published-content access on the server.
- Keep database access and private media storage in the API workspace.

See [Features](docs/features.md) for current behavior and limitations.

## Tech Stack

| Area                     | Technologies                                                         |
| ------------------------ | -------------------------------------------------------------------- |
| Applications             | Next.js 16, React 19, TypeScript                                     |
| API and validation       | Better Auth, Zod 4, OpenAPI                                          |
| Data                     | PostgreSQL 18, Prisma 7                                              |
| Admin editing and styles | Slate, Tailwind CSS 4                                                |
| Public Web styling       | CSS Modules                                                          |
| Testing and quality      | Vitest, React Testing Library, Playwright, ESLint, Oxfmt, TypeScript |
| Workspace tooling        | npm workspaces, Turborepo                                            |

Use Node.js 24.x and npm 12.2.2, as specified in [`.nvmrc`](.nvmrc) and the root package manifest.

## Architecture

The API owns authentication, content operations, media metadata, private file storage, and PostgreSQL access. Admin uses the API for editorial and site administration. Public Web requests published content from anonymous API endpoints and does not connect directly to the database.

| Workspace                                          | Responsibility                                                  |
| -------------------------------------------------- | --------------------------------------------------------------- |
| [`apps/api`](apps/api/README.md)                   | Authentication, API routes, content, media, and database access |
| [`apps/admin`](apps/admin/README.md)               | Editorial and site administration                               |
| [`apps/web`](apps/web/README.md)                   | Public pages and posts                                          |
| [`packages/db`](packages/db)                       | Prisma schema, migrations, client, and seed logic               |
| [`packages/shared`](packages/shared)               | Contracts and types used across workspaces                      |
| [`packages/media-ui`](packages/media-ui/README.md) | Shared media modal and lightbox                                 |
| [`packages/eslint-config`](packages/eslint-config) | Shared application ESLint configuration                         |

See [Architecture](docs/architecture.md) for data flow and security boundaries.

## Getting Started

### Prerequisites

- Node.js 24.x and npm 12.2.2.
- Docker with Docker Compose for the local PostgreSQL 18 database.

From a terminal, clone the repository and install dependencies:

```sh
git clone https://github.com/gaborcserto/nextpress.git
cd nextpress
npm ci
```

Copy the root and application environment templates to `.env` files:

```sh
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/admin/.env.example apps/admin/.env
cp apps/web/.env.example apps/web/.env
```

Set `POSTGRES_VOLUME_NAME` in the root `.env` to the local volume name below. In `apps/api/.env`, set a unique `BETTER_AUTH_SECRET` of at least 32 characters, `ADMIN_EMAIL`, and an `ADMIN_PASSWORD` of at least 15 characters. Keep real `.env` files and secrets out of Git. Do not replace existing environment files or point setup commands at a database containing data you need to preserve.

For a fresh local database, create its volume and start PostgreSQL:

```sh
docker volume create nextpress-local
npm run db:up
```

Before applying migrations, configure the dedicated migration credential as described in the [Development guide](docs/development.md#database-workflow). Do not use the API runtime role for migrations.

Generate the Prisma client, apply the committed migrations, and create the administrator:

```sh
npm run prisma:generate
npm run prisma:deploy
npm run admin:bootstrap
```

Start the applications:

```sh
npm run dev
```

- Admin: <http://localhost:49101>
- Public Web: <http://localhost:49100>
- API: <http://localhost:49102>

For existing databases, migration roles, optional sample content, recovery, Docker volume operations, and troubleshooting, see the [Development guide](docs/development.md).

## Quality and Testing

The workspaces include unit and component tests, guarded database and browser integration suites, and Playwright end-to-end tests. The project uses TypeScript, ESLint, Oxfmt, Prisma validation, and OpenAPI validation. Admin and Public Web target WCAG 2.2 AA.

```sh
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run openapi:validate
```

Database-backed suites require their documented setup. See [Development: Checks](docs/development.md#checks) and [Agent engineering](docs/agent-engineering.md).

## Documentation

- [Documentation index](docs/README.md): project guides.
- [Features](docs/features.md): implemented behavior and limitations.
- [Architecture](docs/architecture.md): application boundaries and data flow.
- [Development](docs/development.md): local setup, database workflow, checks, and troubleshooting.
- [Deployment](docs/deployment.md): self-hosted configuration and operations.
- [Design system](docs/design-system.md): visual ownership, presets, and accessibility.
- [Roadmap](docs/roadmap.md): v1.0 scope and release requirements.
- [Changelog](docs/changelog.md): completed product and platform work.
- [Agent engineering](docs/agent-engineering.md): repository guidance and automation.

Workspace guides: [API](apps/api/README.md), [Admin](apps/admin/README.md), and [Public Web](apps/web/README.md).
