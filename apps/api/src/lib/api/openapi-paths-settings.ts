import { operation, ref } from "./openapi-builders";
import { mutationCodes } from "./openapi-schemas";

import type { OpenAPIV3 } from "openapi-types";

export function addSettingsPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/settings"] = {
    get: operation({
      operationId: "readSettings",
      tag: "Settings",
      summary: "Read administration settings",
      result: ref("Settings"),
      codes: [401, 403, 500],
      description:
        "ADMIN only. Returns defaults for missing settings and exactly one entry per supported OAuth provider without writing rows. Date and time settings govern display and new editor input. Credential presence flags are returned; secrets are never returned.",
      access: "protected",
    }),
    put: operation({
      operationId: "updateSettings",
      tag: "Settings",
      summary: "Update administration settings",
      result: ref("SettingsSaved"),
      codes: [400, ...mutationCodes, 500],
      description:
        "ADMIN only. Listing mode is PAGINATION or LOAD_MORE and postsPerPage is an integer from 1 to 50. Nonblank siteName; URLs must be empty or HTTP(S). Supply exactly one entry per supported OAuth provider. Enabled providers require operational credentials. Requires trusted Origin and application/json. Returns effective credential status flags after saving.",
      access: "protected",
      body: "SettingsUpdate",
    }),
  };

  paths["/api/admin/settings/announcement"] = {
    get: operation({
      operationId: "readAnnouncementSettings",
      tag: "Settings",
      summary: "Read site announcement",
      result: ref("AnnouncementSettings"),
      codes: [401, 403, 500],
      description:
        "ADMIN only. Disabled by default. The link destination is stored only when it is an HTTP(S) URL.",
      access: "protected",
    }),
    put: operation({
      operationId: "updateAnnouncementSettings",
      tag: "Settings",
      summary: "Update site announcement",
      result: ref("AnnouncementSettings"),
      codes: [400, ...mutationCodes, 500],
      description:
        "ADMIN only. Enabled announcements require text. A link requires both a label and an HTTP(S) destination. Requires trusted Origin and application/json; settings mutation rate limit applies.",
      access: "protected",
      body: "AnnouncementSettings",
    }),
  };

  paths["/api/admin/settings/discovery"] = {
    get: operation({
      operationId: "readDiscoverySettings",
      tag: "Settings",
      summary: "Read search indexing and RSS settings",
      result: ref("AdminDiscoverySettings"),
      codes: [401, 403, 500],
      description:
        "ADMIN only. Returns the stored preferences, whether the deployment permits indexing, the effective public state and the canonical origin used for full sitemap and feed URLs. The deployment restriction always overrides the stored indexing preference.",
      access: "protected",
    }),
    put: operation({
      operationId: "updateDiscoverySettings",
      tag: "Settings",
      summary: "Update search indexing and RSS settings",
      result: ref("AdminDiscoverySettings"),
      codes: [400, ...mutationCodes, 500],
      description:
        "ADMIN only. The post limit is an integer from 1 to 100. Content mode is summary or full. Unknown fields are rejected. Requires trusted Origin and application/json; settings mutation rate limit applies.",
      access: "protected",
      body: "DiscoverySettings",
    }),
  };
}

export function addHomepagePreviewPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/homepage/preview"] = {
    post: operation({
      operationId: "previewHomepageDraft",
      tag: "Homepage",
      summary: "Resolve an unsaved Home page composition for Live Preview",
      result: {
        type: "object",
        required: ["homepage", "references"],
        properties: {
          homepage: ref("PublicHomepage"),
          references: ref("AdminHomepageReferences"),
        },
      },
      codes: [400, 401, 403, 500],
      description:
        "Authenticated editors only. Resolves the Home page editor's draft composition for one public template using the same visibility rules as the public homepage. Draft selections of unpublished or scheduled stories are never returned; their references come back with available set to false. A reference the caller may not see is listed without title, slug or cover: editors and admins see every reference, authors see their own. Nothing is stored.",
      access: "protected",
      body: "HomepageDraftPreview",
    }),
  };
}

export function addAppearancePaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/settings/appearance"] = {
    get: operation({
      operationId: "readAppearance",
      tag: "Settings",
      summary: "Read website appearance",
      result: ref("Appearance"),
      codes: [401, 403, 500],
      description:
        "ADMIN only. Returns both templates' settings, normalized field by field. Retired Blog identifiers resolve to Minimal, and unknown or malformed fields fall back to that template's defaults.",
      access: "protected",
    }),
    put: operation({
      operationId: "updateAppearance",
      tag: "Settings",
      summary: "Update website appearance",
      result: ref("Appearance"),
      codes: [400, ...mutationCodes, 500],
      description:
        "ADMIN only. Strict validation of the active template, colour mode and each template's settings (accent and sidebar). Replaces only appearance fields and preserves general, role and OAuth settings; the inactive template's settings are kept. Requires trusted Origin and application/json; settings mutation rate limit applies.",
      access: "protected",
      body: "Appearance",
    }),
  };

  paths["/api/admin/settings/appearance/catalog"] = {
    get: operation({
      operationId: "listAppearanceTemplates",
      tag: "Settings",
      summary: "List selectable website templates and accents",
      result: ref("AppearanceCatalog"),
      codes: [401, 403, 500],
      description:
        "ADMIN only. Returns the API release's supported templates, each with its default accent, accent palettes and available featured layouts.",
      access: "protected",
    }),
  };
}

export function addNavigationPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/navigation"] = {
    get: operation({
      operationId: "listNavigationMenus",
      tag: "Settings",
      summary: "List menus",
      result: ref("NavigationMenuList"),
      codes: [401, 403, 500],
      description: "ADMIN only.",
      access: "protected",
    }),
    post: operation({
      operationId: "mutateNavigationMenu",
      tag: "Settings",
      summary: "Create, replace or delete a menu",
      result: ref("NavigationMenuResult"),
      codes: [400, ...mutationCodes, 409, 500],
      description:
        "ADMIN only. Replaces the menu snapshot atomically. Updates and deletions require the expected version.",
      access: "protected",
      body: "NavigationMenuMutation",
    }),
  };

  const navigationCreate = paths["/api/admin/navigation"].post;

  if (navigationCreate) {
    navigationCreate.responses[201] = navigationCreate.responses[200];
  }
}

export function addHierarchyPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/page-hierarchy"] = {
    get: operation({
      operationId: "readPageHierarchy",
      tag: "Content",
      summary: "List Pages for hierarchy management",
      result: ref("PageHierarchy"),
      codes: [401, 403, 500],
      description: "ADMIN and EDITOR only.",
      access: "protected",
    }),
    put: operation({
      operationId: "updatePageHierarchy",
      tag: "Content",
      summary: "Move or reorder a Page",
      result: ref("PageHierarchyResult"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description:
        "ADMIN and EDITOR only. Requires the previously read parent and sibling order.",
      access: "protected",
      body: "PageHierarchyMutation",
    }),
  };
}
