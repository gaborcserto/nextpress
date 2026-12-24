import {
  DashboardSummarySchema,
  PublicContentIndexQuerySchema,
} from "@nextpress/shared/api-contracts";
import {
  DocumentBrowseSchema,
  DocumentFilenameSchema,
  documentMime,
  ImageVariantIdSchema,
  MediaLibraryBrowseSchema,
} from "@nextpress/shared/media";

import { PrivateReleaseExecutionResultSchema } from "@/lib/validation/private-release";

import { integer, operation, parameter, ref, schema } from "./openapi-builders";
import {
  string,
  nullableString,
  array,
  object,
  id,
  mutationCodes,
} from "./openapi-schemas";

import type { OpenAPIV3 } from "openapi-types";

export const basePaths: OpenAPIV3.PathsObject = {
  "/api/admin/dashboard": {
    get: operation({
      operationId: "getDashboardSummary",
      tag: "Content",
      summary: "Get the editorial dashboard summary",
      result: schema(DashboardSummarySchema),
      codes: [401, 403, 500],
      description:
        "ADMIN and EDITOR see all Posts and Pages; AUTHOR sees only owned content. Missing sessions receive 401 and other roles receive 403. The response is private and non-cacheable. Counts and up to eight entries per list use one snapshot and the default date-based publication rules. Guarded private revisions and releases are outside this projection.",
      access: "protected",
    }),
  },
  "/api/private-drafts/execute": {
    post: operation({
      operationId: "executePrivateReleases",
      tag: "Content",
      summary: "Execute due private releases",
      result: schema(PrivateReleaseExecutionResultSchema),
      codes: [400, ...mutationCodes, 500, 503],
      description:
        "ADMIN Better Auth session, trusted Origin and JSON command with optional after cursor required. Same production-disabled private admission. At most 20 due releases and 50 seconds of work; deployment timeout 60 seconds. Each original scheduling actor is reauthorized under database locks. Overlap and retry are safe through the content fence and atomic execution receipt. Refused releases remain pending. Carry nextCursor as after until the sweep completes, then restart without a cursor to retry refusals; inspect results and alert on repeated refusal. No deployment trigger is installed.",
      access: "protected",
      body: "ExecutePrivateReleases",
    }),
  },
  "/api/private-drafts/{id}": {
    parameters: [id],
    get: operation({
      operationId: "loadPrivateDraft",
      tag: "Content",
      summary:
        "Load private working state with its server save time when recorded, or an authoritative initialization snapshot",
      result: ref("PrivateDraft"),
      codes: [400, 401, 403, 404, 409, 500, 503],
      description:
        "Development rehearsal only; disabled by default and always disabled in production. Requires a nonprivileged database role with the private-table grants. ADMIN/EDITOR all; AUTHOR owned content only. Version zero is an unpersisted initialization snapshot. Latest saved private state recovers after reload. Includes the latest 100 private revision numbers/titles at load; older revisions remain retained. No public writes. Private no-store.",
      access: "protected",
    }),
    put: operation({
      operationId: "savePrivateDraft",
      tag: "Content",
      summary: "Save private content or explicitly manage publication",
      result: ref("PrivateDraft"),
      codes: [400, ...mutationCodes, 404, 409, 500, 503],
      description:
        "Same rehearsal admission and ownership as load. Empty patch initializes a durable copy. Use a fresh UUID per logical save, and exactly the same UUID/body after a lost response. Draft/source/base tokens reject stale edits. Only supported patch fields change; historical fields remain retained. Publication intent is metadata only. Explicit operation RESET with an empty patch and no publication intent appends a complete snapshot from the current authoritative source; it requires the latest draft token and observed currentSourceVersion (GET metadata), even after legacy source drift. Explicit operation RESTORE requires restoreVersion for the same content identity, an empty patch and no publication intent, plus current draft/source/base tokens. It appends historical private content with the current baseline and PRESERVE intent, revalidating references; stale source requires RESET first. RESTORE_LEGACY instead requires legacyRevisionId from this Page and no restoreVersion. It restores only title, slug, excerpt, content, layout and supported raw pageDocument; fields absent from legacy history retain current private values. Historical author identifies the revision actor, not past ownership or kind. GET legacyHistory exposes supported records from the latest 100; unsupported documents are excluded and direct commands refused. Current identity authorization, source/draft/base validation, reference locks and durable replay apply. All private revisions and replay evidence remain retained. No automatic rebase or deletion. Explicit PUBLISH pins the current accepted private revision and atomically updates authoritative content, tags, compatible legacy history, publication receipt and baseline. UNPUBLISH retains historical content/date and cancels pending release. SCHEDULE requires a future offset-aware scheduledFor and pins the current revision; repeating SCHEDULE replaces the pending generation. CANCEL_SCHEDULE retains cancellation evidence. These commands require empty patches, no publication intent, current role/ownership, source/draft/base tokens and publication database privileges. EXECUTE is internal and refused through this PUT; use the secured executor. All lifecycle commands support exact UUID replay.",
      access: "protected",
      body: "PrivateDraftSave",
    }),
  },
  "/api/public/content": {
    get: {
      ...operation({
        operationId: "publicContentIndex",
        tag: "Delivery",
        summary: "Published content index for listings and sitemap",
        result: ref("PublicContentIndex"),
        codes: [400, 500],
        description:
          "Cookie-independent. Published and dated only. Bounded pagination; no body content or ownership information.",
      }),
      parameters: Object.entries(PublicContentIndexQuerySchema.shape).map(
        ([key, value]) =>
          parameter({
            name: key,
            location: "query",
            value: schema(value),
            description: "Bounded content index filter",
            required: false,
          }),
      ),
    },
  },
  "/api/documents": {
    get: {
      ...operation({
        operationId: "browseDocuments",
        tag: "Media",
        summary: "Browse PDF documents",
        result: ref("MediaCollection"),
        codes: [400, 401, 403, 500],
        description: "ADMIN/EDITOR all; AUTHOR owned only.",
        access: "protected",
      }),
      parameters: Object.entries(DocumentBrowseSchema.shape).map(
        ([name, shape]) =>
          parameter({
            name: name,
            location: "query",
            value: schema(shape),
            description: "Document library filter",
            required: false,
          }),
      ),
    },
    post: {
      ...operation({
        operationId: "uploadDocument",
        tag: "Media",
        summary: "Upload a PDF document",
        result: ref("MediaAsset"),
        codes: [400, 401, 403, 415, 429, 500],
        description: "Maximum 10 MiB. ADMIN/EDITOR/AUTHOR only.",
        access: "protected",
        body: undefined,
        success: 201,
      }),
      parameters: [
        parameter({
          name: "filename",
          location: "query",
          value: schema(DocumentFilenameSchema),
          description: "Original PDF filename",
          required: true,
        }),
      ],
      requestBody: {
        required: true,
        content: {
          [documentMime]: { schema: { type: "string", format: "binary" } },
        },
      },
    },
  },
  "/api/media": {
    get: operation({
      operationId: "listMedia",
      tag: "Media",
      summary: "List authorized media",
      result: { type: "array", items: ref("MediaMetadata") },
      codes: [401, 403, 500],
      description: "ADMIN/EDITOR all; AUTHOR owned media only.",
      access: "protected",
    }),
    post: operation({
      operationId: "uploadMedia",
      tag: "Media",
      summary: "Upload validated JPEG, PNG, WebP, AVIF, or GIF",
      result: ref("MediaAsset"),
      codes: [400, 408, ...mutationCodes, 409, 500],
      description:
        "JSON base64 upload, maximum 2 MiB decoded, 2,800,000 encoded request bytes and 16 million pixels; body reading has a 15-second deadline. Validated, auto-oriented and stored in the detected format without source metadata. GIF is the supported animation format. Unsupported animations return HTTP 400 with issue code validation.unsupportedMediaAnimation. Optional original filename is stored as display text. ADMIN/EDITOR/AUTHOR only.",
      access: "protected",
      body: "MediaUpload",
      success: 201,
    }),
  },
  "/api/media/library": {
    get: {
      ...operation({
        operationId: "browseMedia",
        tag: "Media",
        summary: "Browse authorized media",
        result: ref("MediaCollection"),
        codes: [400, 401, 403, 500],
        description:
          "Pages contain at most 24 assets. ADMIN/EDITOR all; AUTHOR owned media only.",
        access: "protected",
      }),
      parameters: Object.entries(MediaLibraryBrowseSchema.shape).map(
        ([name, shape]) =>
          parameter({
            name: name,
            location: "query",
            value: schema(shape),
            description: "Media library filter",
            required: false,
          }),
      ),
    },
  },
  "/api/media/folders": {
    get: {
      ...operation({
        operationId: "listMediaFolders",
        tag: "Media",
        summary: "List virtual media folders",
        result: ref("MediaFolderPage"),
        codes: [401, 403, 500],
        description:
          "Lists a bounded page of direct child folders for authorized editorial users; optional parentId and cursor support navigation. Folder records do not affect media visibility.",
        access: "protected",
      }),
      parameters: [
        parameter({
          name: "parentId",
          location: "query",
          value: { type: "string", nullable: true },
          description: "Parent folder ID; omit or pass null for root.",
        }),
        parameter({
          name: "cursor",
          location: "query",
          value: string,
          description: "Continue after this child folder ID.",
          required: false,
        }),
        parameter({
          name: "limit",
          location: "query",
          value: { type: "integer", minimum: 1, maximum: 100, default: 40 },
          description: "Maximum number of direct child folders.",
          required: false,
        }),
      ],
    },
    post: operation({
      operationId: "createMediaFolder",
      tag: "Media",
      summary: "Create a virtual media folder",
      result: object({ id: string, name: string, parentId: nullableString }),
      codes: [400, 401, 403, 404, 409, 500],
      description:
        "ADMIN/EDITOR only. Names are unique among siblings; parentId null creates a root folder.",
      access: "protected",
      body: "MediaFolderMutation",
      success: 201,
    }),
  },
  "/api/media/folders/{id}": {
    parameters: [id],
    get: operation({
      operationId: "getMediaFolderPath",
      tag: "Media",
      summary: "Get virtual folder breadcrumbs",
      result: array(
        object({ id: string, name: string, parentId: nullableString }),
      ),
      codes: [401, 403, 404, 500],
      description:
        "Returns the selected folder and its ancestors in root-to-leaf order without listing descendants.",
      access: "protected",
    }),
    patch: operation({
      operationId: "updateMediaFolder",
      tag: "Media",
      summary: "Rename or move a virtual folder",
      result: object({ id: string, name: string, parentId: nullableString }),
      codes: [400, 401, 403, 404, 409, 500],
      description:
        "ADMIN/EDITOR only. Rejects cycles and duplicate sibling names.",
      access: "protected",
      body: "MediaFolderMutation",
    }),
    delete: operation({
      operationId: "deleteMediaFolder",
      tag: "Media",
      summary: "Delete an empty virtual folder",
      result: ref("Success"),
      codes: [401, 403, 404, 409, 500],
      description:
        "ADMIN/EDITOR only. Folders with child folders or media are preserved.",
      access: "protected",
    }),
  },
  "/api/media/folders/move": {
    post: operation({
      operationId: "moveMediaAssets",
      tag: "Media",
      summary: "Move selected media assets",
      result: object({ moved: integer }),
      codes: [400, 401, 403, 404, 500],
      description:
        "Moves at most 100 assets atomically. AUTHOR moves are limited to owned assets. Null folderId moves assets to root.",
      access: "protected",
      body: "MediaMove",
    }),
  },
  "/api/media/{id}/metadata": {
    parameters: [id],
    get: operation({
      operationId: "mediaDetails",
      tag: "Media",
      summary: "Read asset metadata",
      result: ref("MediaDetails"),
      codes: [401, 403, 404, 500],
      description:
        "ADMIN/EDITOR all; AUTHOR owned only. Usage is an aggregate flag available to ADMIN/EDITOR.",
      access: "protected",
    }),
    patch: operation({
      operationId: "editMedia",
      tag: "Media",
      summary: "Edit asset metadata",
      result: ref("MediaAsset"),
      codes: [400, ...mutationCodes, 404, 500],
      description:
        "ADMIN/EDITOR all; AUTHOR owned only. An empty alternative text marks a decorative image.",
      access: "protected",
      body: "MediaEdit",
    }),
  },
  "/api/media/{id}": {
    parameters: [id],
    get: operation({
      operationId: "serveMedia",
      tag: "Media",
      summary: "Serve authorized or published referenced media",
      result: { type: "string", format: "binary" },
      codes: [404, 500],
      description:
        "Private media requires an editor/admin or owning author session. PDF documents are delivered as attachments to authorized sessions. No-store.",
      access: "optional",
    }),
    delete: operation({
      operationId: "deleteMedia",
      tag: "Media",
      summary: "Delete unreferenced media",
      result: ref("Success"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description:
        "ADMIN/EDITOR all; AUTHOR owned only. References in published content, drafts or revision history block deletion.",
      access: "protected",
    }),
  },
  "/api/public/media/{id}": {
    parameters: [id],
    get: operation({
      operationId: "publicMedia",
      tag: "Media",
      summary: "Serve only publicly referenced images or PDF documents",
      result: { type: "string", format: "binary" },
      codes: [404, 500],
      description:
        "Requires an exact media reference from published, dated content. Ignores sessions; no-store.",
      access: "public",
    }),
  },
  "/api/media/{id}/variants/{variant}": {
    parameters: [
      id,
      parameter({
        name: "variant",
        location: "path",
        value: schema(ImageVariantIdSchema),
        description: "Supported image variant preset",
        required: true,
      }),
    ],
    get: operation({
      operationId: "serveMediaVariant",
      tag: "Media",
      summary: "Serve an authorized completed image variant",
      result: { type: "string", format: "binary" },
      codes: [404, 500],
      description:
        "ADMIN/EDITOR or owning AUTHOR access; otherwise requires an exact reference from currently published content. Current-source version 1 WebP or a bounded canonical image fallback for thumbnail; no-store. Other missing variants return 404.",
      access: "optional",
    }),
  },
  "/api/public/media/{id}/variants/{variant}": {
    parameters: [
      id,
      parameter({
        name: "variant",
        location: "path",
        value: schema(ImageVariantIdSchema),
        description: "Supported image variant preset",
        required: true,
      }),
    ],
    get: operation({
      operationId: "publicMediaVariant",
      tag: "Media",
      summary: "Serve a currently referenced public image variant",
      result: { type: "string", format: "binary" },
      codes: [404, 500],
      description:
        "Requires an exact media reference from published, dated content. Serves current-source version 1 WebP or a bounded canonical image fallback for thumbnail. Ignores sessions; no-store. Other missing variants return 404.",
      access: "public",
    }),
  },
  "/api/pages/{id}/revisions": {
    parameters: [id],
    get: {
      ...operation({
        operationId: "listRevisions",
        tag: "Content",
        summary: "List working revisions or preview one",
        result: { oneOf: [ref("RevisionList"), ref("RevisionRecord")] },
        codes: [401, 403, 404, 500],
        description:
          "Authenticated ADMIN/EDITOR or owning AUTHOR only. Private no-store. The current working copy includes its update timestamp; saved revisions include their recorded author name when available. The current snapshot includes its configured listing tag slug. A historical preview requires explicit revisionId; public delivery is never overridden.",
        access: "protected",
      }),
      parameters: [
        parameter({
          name: "revisionId",
          location: "query",
          value: string,
          description: "Exact revision identity for authenticated preview.",
          required: false,
        }),
      ],
    },
    post: operation({
      operationId: "saveRevision",
      tag: "Content",
      summary: "Save an independent working revision",
      result: ref("RevisionRecord"),
      codes: [400, ...mutationCodes, 409, 500],
      description:
        "Requires expectedVersion and a full revision snapshot. Does not change published content. Authenticated ADMIN/EDITOR or owning AUTHOR.",
      access: "protected",
      body: "RevisionInput",
      success: 201,
    }),
    patch: operation({
      operationId: "revisionAction",
      tag: "Content",
      summary: "Restore, publish or unpublish a revision",
      result: { type: "object", additionalProperties: true },
      codes: [400, ...mutationCodes, 404, 409, 500],
      description:
        "Requires exact revisionId and expectedVersion. Restore creates a new draft and never publishes. Publishing preserves the current publication date, including future schedules, and assigns now only when undated. Unpublishing an ordinary page sets DRAFT and retains the publication date. The Homepage cannot be unpublished (409, PROTECTED_HOMEPAGE_STATUS) and cannot take a revision of another page type (409, PROTECTED_SYSTEM_PAGE_IDENTITY). Publishing a Homepage revision keeps only references that are still public: unavailable stories, categories and a base page are removed, and an unavailable base page falls back to the latest stories. The response is the page with homepagePublication: null, or with removedReferences and baseFellBack after a Homepage publish. Author publishing rights remain scoped to owned content.",
      access: "protected",
      body: "RevisionAction",
    }),
  },
  "/api/health": {
    get: operation({
      operationId: "health",
      tag: "Health",
      summary: "Application liveness",
      result: ref("Health"),
      codes: [],
      description:
        "Public, uncached application response. Does not check PostgreSQL or operational readiness.",
    }),
  },
};
