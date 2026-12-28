import {
  PageListFiltersSchema,
  PostListFiltersSchema,
  TaxonomyListFiltersSchema,
} from "@nextpress/shared/api-contracts";

import { operation, parameter, ref } from "./openapi-builders";
import {
  addAppearancePaths,
  addHierarchyPaths,
  addHomepagePreviewPaths,
  addNavigationPaths,
  addSettingsPaths,
} from "./openapi-paths-settings";
import {
  string,
  array,
  id,
  listParameters,
  pagination,
  mutationCodes,
  readScope,
  writeScope,
} from "./openapi-schemas";

import type { OpenAPIV3 } from "openapi-types";

export function addAdminPaths(paths: OpenAPIV3.PathsObject) {
  addRecordPaths(paths);
  addTaxonomyPaths(paths);
  addUserPaths(paths);
  addUserRecordPaths(paths);
  addProfilePaths(paths);
  addSettingsPaths(paths);
  addHomepagePreviewPaths(paths);
  addAppearancePaths(paths);
  addNavigationPaths(paths);
  addHierarchyPaths(paths);
}

type RecordPaths = { path: string; kind: string; detail: string };

const recordTypes: RecordPaths[] = [
  { path: "pages", kind: "Page", detail: "PageDetail" },
  { path: "post", kind: "Post", detail: "PostDetail" },
];

function addRecordPaths(paths: OpenAPIV3.PathsObject) {
  for (const record of recordTypes) {
    addRecordCollection(paths, record);
    addRecordItem(paths, record);
    addRecordBulk(paths, record);
    addRecordDuplicate(paths, record);
  }
}

function pageTypeGuidance(path: string) {
  return path === "pages"
    ? " Use layout STANDARD, HOME, POSTS, or GALLERY for supported page behavior. HOME is the single site Homepage and stays published; a competing write returns 409. POSTS accepts listingTaxonomyId for an existing tag; null clears it."
    : "";
}

function addRecordCollection(
  paths: OpenAPIV3.PathsObject,
  { path, kind }: RecordPaths,
) {
  paths[`/api/${path}`] = {
    get: recordListOperation(path, kind),
    post: operation({
      operationId: `create${kind}`,
      tag: "Content",
      summary: `Create ${kind.toLowerCase()}`,
      result: ref("ContentRecord"),
      codes: [400, ...mutationCodes, 409, 500],
      description: `${writeScope} Content and excerpt are serialized RichDocument JSON strings, not editor arrays. Unknown fields are stripped.${pageTypeGuidance(path)}`,
      access: "protected",
      body: `${kind}Create`,
      success: 201,
    }),
  };
}

function recordListOperation(path: string, kind: string) {
  const list = operation({
    operationId: `list${kind}s`,
    tag: "Content",
    summary: `List ${path}`,
    result:
      path === "pages"
        ? {
            anyOf: [
              ref("ContentList"),
              ref("ParentOptions"),
              ref("HomepageSelection"),
            ],
          }
        : ref("ContentList"),
    codes: [400, 403, 500],
    description: `${readScope} Search matches title or slug. Sorting defaults to updatedAt descending, with ID as the tie-breaker. Publication status is evaluated at request time.`,
    access: "optional",
  });
  list.parameters = recordListParameters(path);

  return list;
}

function recordListParameters(path: string) {
  return path === "pages"
    ? [
        ...pagination,
        ...listParameters(PageListFiltersSchema.shape),
        parameter({
          name: "select",
          location: "query",
          value: { ...string, enum: ["parent", "homepage"] },
          description:
            "Parent options or the existing Homepage ID; both bypass pagination. Other values or duplicates are rejected.",
        }),
      ]
    : [...pagination, ...listParameters(PostListFiltersSchema.shape)];
}

function addRecordItem(
  paths: OpenAPIV3.PathsObject,
  { path, kind, detail }: RecordPaths,
) {
  paths[`/api/${path}/{id}`] = {
    parameters: [id],
    get: operation({
      operationId: `read${kind}`,
      tag: "Content",
      summary: `Read ${kind.toLowerCase()} editor projection`,
      result: ref(detail),
      codes: [404, 500],
      description: `${readScope} Returns {item} with rich-content arrays; this differs from mutation payloads.`,
      access: "optional",
    }),
    put: operation({
      operationId: `update${kind}`,
      tag: "Content",
      summary: `Update ${kind.toLowerCase()}`,
      result: ref("ContentRecord"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description: `${writeScope} Partial update despite PUT; expectedVersion from editorial GET workingVersion is required. Missing versions return 400; stale versions return 409 without writing. Content type cannot change. Protected system page identity changes return 409 with code PROTECTED_SYSTEM_PAGE_IDENTITY. The Homepage cannot move to draft (409, PROTECTED_HOMEPAGE_STATUS). A page selected as the published Homepage base cannot change its layout (409, HOMEPAGE_BASE_IN_USE). Explicit publication validates the merged title and slug. Omitted status/date preserve publication state and schedule. PUBLISHED with a future publishedAt is scheduled; public delivery starts at that instant without a worker. Provide publishedAt as an ISO 8601 instant with Z or an explicit offset. Explicit null publishedAt means now for PUBLISHED, null for DRAFT. Unpublishing retains the historical date unless explicitly cleared. Saving published content updates live content. Unknown fields are stripped.${pageTypeGuidance(path)}`,
      access: "protected",
      body: `${kind}Update`,
    }),
    delete: operation({
      operationId: `delete${kind}`,
      tag: "Content",
      summary: `Delete ${kind.toLowerCase()}`,
      result: ref("Success"),
      codes: [...mutationCodes, 404, 409, 500],
      description:
        "ADMIN or EDITOR. Requires trusted Origin; bodyless DELETE needs no Content-Type. The Homepage and a page selected as the Homepage base return 409 (HOMEPAGE_BASE_IN_USE for the base).",
      access: "protected",
    }),
  };
}

function addRecordBulk(
  paths: OpenAPIV3.PathsObject,
  { path, kind }: RecordPaths,
) {
  paths[`/api/${path}/bulk`] = {
    post: operation({
      operationId: `bulk${kind}Content`,
      tag: "Content",
      summary: `Apply a bulk action to selected ${path === "pages" ? "pages" : "posts"}`,
      result: ref("BulkContentResult"),
      codes: [400, ...mutationCodes, 500],
      description: `${writeScope} Bulk publish, move to draft, or add a tag (Posts only) to up to 100 items, each with the workingVersion read from the list. Each item is applied separately: the response has one outcome per item (updated, unchanged or failed with a code such as conflict, forbidden, notFound, protected or validation). Partial success returns 200. Draft moves of protected system pages fail per item. Unexpected failures return 500.`,
      access: "protected",
      body: "BulkContentCommand",
    }),
  };
}

function addRecordDuplicate(
  paths: OpenAPIV3.PathsObject,
  { path, kind }: RecordPaths,
) {
  paths[`/api/${path}/{id}/duplicate`] = {
    parameters: [id],
    post: operation({
      operationId: `duplicate${kind}`,
      tag: "Content",
      summary: `Duplicate ${kind.toLowerCase()} as a draft`,
      result: ref("ContentRecord"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description: `${writeScope} Creates a DRAFT copy with a new identity, a unique slug ending in -copy, and the duplicating actor as author. Editable content, excerpt, tags, cover and gallery references and structured content are copied; media files are not duplicated. Revisions, publication dates, scheduled state, and menu placement are not copied. Protected system pages return 409 with code PROTECTED_SYSTEM_PAGE_IDENTITY.`,
      access: "protected",
      body: undefined,
      success: 201,
    }),
  };
}

function addTaxonomyPaths(paths: OpenAPIV3.PathsObject) {
  addTagsPaths(paths);
  addTagLinkPaths(paths);
  addAdminTagsPaths(paths);
  addAdminTagItemPaths(paths);
}

function addTagsPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/tags"] = {
    get: tagSearchOperation(),
    post: operation({
      operationId: "createTag",
      tag: "Tags",
      summary: "Create or reuse a tag",
      result: ref("Tag"),
      codes: [400, ...mutationCodes, 409, 500],
      description:
        "ADMIN, EDITOR or AUTHOR. Existing case-insensitive name is reused with status 201.",
      access: "protected",
      body: "TagCreate",
      success: 201,
    }),
    delete: tagDeleteOperation(),
  };
}

function tagSearchOperation() {
  return {
    ...operation({
      operationId: "searchTags",
      tag: "Tags",
      summary: "Search tags",
      result: array(ref("Tag")),
      codes: [400, 500],
      description:
        "Public. Queries shorter than two trimmed characters return []; at most 20 results.",
    }),
    parameters: [
      parameter({
        name: "query",
        location: "query",
        value: { ...string, maxLength: 200, default: "" },
        description: "Search by name or slug.",
      }),
    ],
  };
}

function tagDeleteOperation() {
  return {
    ...operation({
      operationId: "deleteTag",
      tag: "Tags",
      summary: "Delete a tag",
      result: ref("DeletedTag"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description: "ADMIN or EDITOR. Requires trusted Origin.",
      access: "protected",
    }),
    parameters: [
      parameter({
        name: "id",
        location: "query",
        value: { ...string, maxLength: 64 },
        description: "Nonempty trimmed tag ID.",
        required: true,
      }),
    ],
  };
}

function addTagLinkPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/tags/link"] = {
    parameters: [
      parameter({
        name: "entityId",
        location: "query",
        value: { ...string, minLength: 1, maxLength: 64 },
        description: "Nonempty trimmed page/post ID.",
        required: true,
      }),
    ],
    get: operation({
      operationId: "readTagLinks",
      tag: "Tags",
      summary: "Read assigned tags",
      result: array(ref("Tag")),
      codes: [400, 403, 404, 500],
      description: readScope,
      access: "optional",
    }),
    put: operation({
      operationId: "replaceTagLinks",
      tag: "Tags",
      summary: "Replace assigned tags",
      result: ref("Success"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description: `${writeScope} Tags are replaced immediately in one transaction and advance the Page workingVersion. Clients must reload the version before a later scalar save. Concurrent content writers may return 409 without partial changes.`,
      access: "protected",
      body: "TagLinks",
    }),
  };
}

function addAdminTagsPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/tags"] = {
    post: operation({
      operationId: "createAdminCategory",
      tag: "Tags",
      summary: "Create a category with a name and slug",
      result: ref("Tag"),
      codes: [400, ...mutationCodes, 409, 500],
      description:
        "ADMIN or EDITOR. Requires trusted Origin. Slugs are unique across taxonomy records.",
      access: "protected",
      body: "TagUpdate",
    }),
    get: {
      ...operation({
        operationId: "listTagsWithUsage",
        tag: "Tags",
        summary: "List tags or categories with post usage counts",
        result: { oneOf: [array(ref("TagWithUsage")), ref("TaxonomyList")] },
        codes: [400, 401, 403, 500],
        description:
          "ADMIN, EDITOR or AUTHOR. With no query parameters, returns the legacy array of up to 500 tags. For a paginated list, supply type=TAG or type=CATEGORY. Search matches name or slug. Sorting defaults to name ascending, with ID as the tie-breaker.",
        access: "protected",
      }),
      parameters: [
        ...pagination,
        ...listParameters(TaxonomyListFiltersSchema.shape),
      ],
    },
  };
}

function addAdminTagItemPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/tags/{id}"] = {
    parameters: [
      parameter({
        name: "id",
        location: "path",
        value: string,
        description: "Nonempty trimmed tag ID; no route-level length limit.",
      }),
    ],
    delete: {
      ...operation({
        operationId: "deleteAdminTag",
        tag: "Tags",
        summary: "Delete a tag or an unreferenced category from administration",
        result: ref("DeletedTag"),
        codes: [400, ...mutationCodes, 404, 409, 500],
        description: "ADMIN or EDITOR. Requires trusted Origin.",
        access: "protected",
      }),
      parameters: [
        parameter({
          name: "type",
          location: "query",
          value: { type: "string", enum: ["CATEGORY"] },
          description: "Omit to delete a tag.",
        }),
      ],
    },
    patch: operation({
      operationId: "updateAdminTag",
      tag: "Tags",
      summary:
        "Update a tag or category name and slug without changing its content relationships",
      result: ref("Tag"),
      codes: [400, 401, 403, 404, 409, 500],
      description:
        "ADMIN or EDITOR. Requires trusted Origin. Slugs are unique across taxonomy records.",
      access: "protected",
      body: "TagUpdate",
    }),
  };
}

function addUserPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/users"] = {
    get: operation({
      operationId: "listUsers",
      tag: "Users",
      summary: "List users",
      result: ref("Users"),
      codes: [401, 403, 500],
      description:
        "ADMIN only. At most 500, newest first. No credential/session data returned.",
      access: "protected",
    }),
  };
  paths["/api/admin/users/create"] = {
    post: operation({
      operationId: "createUser",
      tag: "Users",
      summary: "Provision a user",
      result: ref("CreatedUser"),
      codes: [400, ...mutationCodes, 409, 500],
      description:
        "ADMIN only. Omitted role uses the configured default user role. Password is optional. Requires trusted Origin and application/json.",
      access: "protected",
      body: "UserCreate",
      success: 201,
    }),
  };
}

function addUserRecordPaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/admin/users/{id}"] = {
    parameters: [
      parameter({
        name: "id",
        location: "path",
        value: { ...string, minLength: 1, maxLength: 64 },
        description: "User ID.",
      }),
    ],
    delete: operation({
      operationId: "deleteUser",
      tag: "Users",
      summary: "Delete a user",
      result: ref("Success"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description:
        "ADMIN only. Requires trusted Origin. The final administrator cannot be deleted.",
      access: "protected",
    }),
  };
  paths["/api/admin/users/{id}/role"] = {
    parameters: [
      parameter({
        name: "id",
        location: "path",
        value: { ...string, minLength: 1, maxLength: 64 },
        description: "User ID.",
      }),
    ],
    patch: operation({
      operationId: "updateUserRole",
      tag: "Users",
      summary: "Assign a user role",
      result: ref("UpdatedRole"),
      codes: [400, ...mutationCodes, 404, 409, 500],
      description:
        "ADMIN only. Requires trusted Origin and application/json. The final administrator cannot be demoted.",
      access: "protected",
      body: "RoleUpdate",
    }),
  };
}

function addProfilePaths(paths: OpenAPIV3.PathsObject) {
  paths["/api/profile"] = {
    get: operation({
      operationId: "getProfile",
      tag: "Users",
      summary: "Read the signed-in account profile",
      result: ref("Profile"),
      codes: [401, 403, 404, 500],
      description:
        "Any signed-in role. Returns only the caller's own account: personal fields, avatar reference and content counts. Roles and credentials are never returned.",
      access: "protected",
    }),
    patch: operation({
      operationId: "updateProfile",
      tag: "Users",
      summary: "Update the signed-in account profile",
      result: ref("Profile"),
      codes: [400, ...mutationCodes, 401, 403, 404, 500],
      description:
        "Any signed-in role, own account only. Accepts the display name, first and last name, website (http or https), biography (plain text) and a local avatar from the Media Library (an image that is not part of private work), or null to clear it. Unknown fields are rejected. Requires trusted Origin and application/json.",
      access: "protected",
      body: "ProfileUpdate",
    }),
  };
  paths["/api/admin/users/{id}/profile"] = {
    parameters: [
      parameter({
        name: "id",
        location: "path",
        value: { ...string, minLength: 1, maxLength: 64 },
        description: "User ID.",
      }),
    ],
    get: operation({
      operationId: "getUserProfile",
      tag: "Users",
      summary: "Read another account profile",
      result: ref("Profile"),
      codes: [401, 403, 404, 500],
      description:
        "ADMIN only. Personal fields, avatar reference and content counts of the account. Roles are read from the Users list.",
      access: "protected",
    }),
    patch: operation({
      operationId: "updateUserProfile",
      tag: "Users",
      summary: "Update another account profile",
      result: ref("Profile"),
      codes: [400, ...mutationCodes, 401, 403, 404, 500],
      description:
        "ADMIN only. Same fields and rules as the signed-in profile. Roles change only through the role route. Requires trusted Origin and application/json.",
      access: "protected",
      body: "ProfileUpdate",
    }),
  };
}
