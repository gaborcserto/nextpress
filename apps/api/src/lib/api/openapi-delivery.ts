import {
  PublicPaginationSchema,
  PublicSearchQuerySchema,
  PublicSearchResultSchema,
  PublicTaxonomyParamsSchema,
} from "@nextpress/shared/api-contracts";

import { operation, parameter, ref, schema } from "./openapi-builders";

import type { OpenAPIV3 } from "openapi-types";

const string = { type: "string" } as const;
export const deliveryPaths: OpenAPIV3.PathsObject = {};

for (const [path, result, operationId] of [
  ["public/posts", "PublicPostBatch", "publicPosts"],
  ["public/posts/{slug}", "PublicContent", "publicPost"],
  [
    "public/posts/{slug}/adjacent",
    "PublicPostNeighbours",
    "publicPostNeighbours",
  ],
  ["public/pages/{slug}", "PublicContent", "publicPage"],
  ["public/home", "PublicContent", "publicHome"],
  ["public/menus", "PublicMenus", "publicMenus"],
  ["public/navigation", "PublicNavigation", "publicNavigation"],
  ["public/settings", "PublicSiteSettings", "publicSettings"],
  ["public/feed", "PublicFeed", "publicFeed"],
  ["discovery/session", "SessionDiscovery", "sessionDiscovery"],
  ["discovery/providers", "ProviderDiscovery", "providerDiscovery"],
]) {
  const read = operation({
    operationId: operationId,
    tag: "Delivery and discovery",
    summary: operationId,
    result: ref(result),
    codes:
      path.includes("{slug}") ||
      path === "public/home" ||
      path === "public/feed"
        ? [404, 500]
        : path === "public/posts"
          ? [400, 500]
          : [500],
    description: path.startsWith("public/")
      ? "Cookie-independent delivery. Only PUBLISHED content with explicit publication time at or before the request is visible. Uncached."
      : "Same-origin discovery; session identity is validated by Better Auth and roles read live. No tokens or credentials returned.",
    access: path === "discovery/session" ? "optional" : "public",
  });

  if (path.includes("{slug}")) {
    read.parameters = [
      parameter({
        name: "slug",
        location: "path",
        value: string,
        description: "Canonical content slug.",
      }),
    ];
  }

  if (path === "public/pages/{slug}") {
    read.parameters?.push(
      parameter({
        name: "path",
        location: "query",
        value: string,
        description: "Require the currently published canonical Page path.",
      }),
    );
  }

  if (path === "public/posts") {
    read.parameters = Object.entries(PublicPaginationSchema.shape).map(
      ([key, value]) =>
        parameter({
          name: key,
          location: "query",
          value: schema(value),
          description: "Single bounded decimal integer; duplicates rejected.",
        }),
    );
  }

  deliveryPaths[`/api/${path}`] = { get: read };
}

const publishedTags = operation({
  operationId: "publicTags",
  tag: "Delivery and discovery",
  summary: "Tags assigned to publicly published posts",
  result: ref("PublicTagBatch"),
  codes: [400, 500],
  description:
    "Cookie-independent, uncached delivery. Only TAG definitions assigned to POST/PUBLISHED records with a non-null publication time at or before now are listed, each with postCount of those visible posts. Ordered by slug with bounded limit-plus-one pagination; total counts every listed tag. Duplicate, unknown and malformed query parameters are rejected. No draft-only, scheduled-only, unassigned or page-only tags.",
  access: "public",
});
publishedTags.parameters = Object.entries(PublicPaginationSchema.shape).map(
  ([key, value]) =>
    parameter({
      name: key,
      location: "query",
      value: schema(value),
      description: "Single bounded decimal integer.",
    }),
);
deliveryPaths["/api/public/tags"] = { get: publishedTags };

const publishedCategories = operation({
  operationId: "publicCategories",
  tag: "Delivery and discovery",
  summary: "Categories assigned to publicly published posts",
  result: ref("PublicCategoryBatch"),
  codes: [400, 500],
  description:
    "Cookie-independent, uncached delivery. Only CATEGORY definitions assigned to POST/PUBLISHED records with a non-null publication time at or before now are listed, each with postCount of those visible posts. Ordered by slug with bounded limit-plus-one pagination; total counts every listed category. Duplicate, unknown and malformed query parameters are rejected. Categories with no visible posts are omitted.",
  access: "public",
});
publishedCategories.parameters = Object.entries(
  PublicPaginationSchema.shape,
).map(([key, value]) =>
  parameter({
    name: key,
    location: "query",
    value: schema(value),
    description: "Single bounded decimal integer.",
  }),
);
deliveryPaths["/api/public/categories"] = { get: publishedCategories };

const publishedHomepage = operation({
  operationId: "publicHomepage",
  tag: "Delivery and discovery",
  summary: "Editorial homepage sections",
  result: ref("PublicHomepage"),
  codes: [500],
  description:
    "Cookie-independent, uncached delivery. The optional template query (minimal or magazine) selects the sections that template renders; without it the configured template is used. Only the Home page published state is read, and only publicly visible stories are returned. Sections with a switch off, and sections the template does not support (categories and ticker are Magazine only), are omitted. Carousel visibility follows the Home page setting for that template. featuredLayout is the Magazine layout of the featured group. The announcement is null unless enabled.",
  access: "public",
});
publishedHomepage.parameters = [
  parameter({
    name: "template",
    location: "query",
    value: { type: "string", enum: ["minimal", "magazine"] },
    description: "Template whose sections are returned.",
  }),
];
deliveryPaths["/api/public/homepage"] = { get: publishedHomepage };

const taxonomyArchive = operation({
  operationId: "publicTaxonomyPosts",
  tag: "Delivery and discovery",
  summary: "Published posts assigned to a category or tag",
  result: ref("PublicTaxonomyBatch"),
  codes: [400, 404, 500],
  description:
    "Cookie-independent, uncached delivery. Taxonomy definitions have no privacy state. Only POST/PUBLISHED records with non-null publication time at or before now are included. Missing or invalid type/slug returns 404; existing empty definitions return an empty batch. Bounded newest-first pagination; duplicate or unknown query parameters rejected.",
  access: "public",
});
taxonomyArchive.parameters = [
  ...Object.entries(PublicTaxonomyParamsSchema.shape).map(([key, value]) =>
    parameter({
      name: key,
      location: "path",
      value: schema(value),
      description: "Taxonomy type (CATEGORY or TAG) and canonical slug.",
    }),
  ),
  ...Object.entries(PublicPaginationSchema.shape).map(([key, value]) =>
    parameter({
      name: key,
      location: "query",
      value: schema(value),
      description: "Single bounded decimal integer.",
    }),
  ),
];
deliveryPaths["/api/public/taxonomies/{type}/{slug}"] = {
  get: taxonomyArchive,
};

const search = operation({
  operationId: "publicSearch",
  tag: "Delivery and discovery",
  summary: "Search published posts and pages",
  result: schema(PublicSearchResultSchema),
  codes: [400, 500],
  description:
    "Uncached public search. Published-at or before now only. Ten results per page, up to page 100; 200-character query. Title matches rank first; newest and slug break ties. Taxonomies come only from published posts. Duplicate and unknown parameters rejected.",
  access: "public",
});
search.parameters = Object.entries(PublicSearchQuerySchema.shape).map(
  ([key, value]) =>
    parameter({
      name: key,
      location: "query",
      value: schema(value),
      description: "Validated search parameter.",
    }),
);
deliveryPaths["/api/public/search"] = { get: search };
