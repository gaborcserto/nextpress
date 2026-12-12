---
name: nextpress-security
description: Implement or review security-sensitive NextPress changes, including authentication, authorization, sessions, input validation, media and uploads, embeds, external requests, secrets, dependencies and resource limits.
---

# Security

`AGENTS.md` sets the non-negotiable security rules. This skill describes how to apply and review them. Review-only work reports findings and does not implement changes unless implementation is in scope.

## Trace the boundary

Trace untrusted data from its entry point (request body, query, path, headers, cookies, uploaded files, rich content, URLs, external responses) to the sensitive operation it reaches: persistence, file system, outgoing request, HTML rendering or a privileged action. For each finding identify the realistic prerequisites: attacker identity and role, required configuration and the reachable path.

- **Identity and authorization:** Better Auth establishes identity in `apps/api`. Check authorization separately on the server for every protected operation, including ownership and role, using the existing helpers such as `withAuth`. Hidden UI controls and client-provided roles are never a boundary. Keep Admin a same-origin API consumer.
- **Sessions and CSRF:** preserve the existing session cookie attributes, trusted-origin normalization and same-origin checks for state-changing requests. Do not widen trusted origins or accept wildcard aliases.
- **Validation:** validate at the owning API boundary with the existing Zod schemas; bound sizes, counts, pagination and sort fields with allowlists. Validation does not replace authorization, constraints, transactions or rate limits.
- **Public projection:** the Public Web consumes anonymous `/api/public/*` projections. Preserve publication eligibility, private-field rejection, preview isolation and revocation on unpublish; do not leak private titles or IDs through errors.
- **Media and uploads:** keep bounded body reads, content sniffing over declared MIME types, `nosniff`, storage path checks, authorization on original and variant delivery and reference-aware deletion. Treat image decoding as expensive work subject to resource limits.
- **Rich content and embeds:** render through the existing structured renderer and sanitization; never inject raw HTML. Future video and social embeds use an allowlist of providers and URL patterns, sandboxed frames with minimal permissions, privacy-preserving defaults and an explicit CSP update; do not fetch arbitrary user-supplied URLs server-side.
- **Outgoing requests (SSRF):** request only configured or allowlisted origins; reject redirects to other origins, private and loopback addresses unless explicitly configured; apply timeouts and response size limits.
- **Resource limits:** check request body limits before parsing, rate limits, concurrency and timeouts on expensive work, and behavior across replicas.
- **Secrets and logging:** keep secrets in ignored environment files and server-only modules; never log credentials, tokens, cookies or database URLs. Preserve request correlation and stable minimal client errors.
- **Dependencies:** follow the [dependency workflow](../../workflows/dependency-update.md). Inspect exact versions, install scripts and transitive impact; run `npm audit --omit=dev` for production scope.

## Findings and verification

For each finding give the exact location, evidence, impact, prerequisites and the smallest corrective direction. Distinguish confirmed defects from hypotheses, deployment-dependent risks and preferences; a static observation is not an exploit. Assign security-sensitive fixes a focused regression test at the boundary that failed, covering the denied case as well as the permitted one. Database-backed authorization and integrity behavior needs the guarded disposable PostgreSQL runners with the restricted runtime role; mocks are not evidence of database behavior. Deployment-specific controls (ingress, storage isolation, secrets rotation, backups) stay open release gates until verified in the target topology.
