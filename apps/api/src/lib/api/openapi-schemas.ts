import { AppearanceCatalogSchema, AppearanceSchema } from "@nextpress/shared";
import {
  ApiErrorSchema,
  TagSchema,
  TagWithUsageSchema,
  ContentRecordSchema,
  ContentListSchema,
  HomepageSelectionSchema,
  TaxonomyListSchema,
  EditorialPageSchema,
  EditorialPostSchema,
  PublicContentSchema,
  PublicTaxonomyBatchSchema,
  PublicTagBatchSchema,
  PublicCategoryBatchSchema,
  PublicHomepageSchema,
  PublicPostBatchSchema,
  PublicPostNeighboursSchema,
  PublicNavigationSchema,
  PublicMenusSchema,
  PageHierarchyMutationSchema,
  NavigationMenuListSchema,
  NavigationMenuMutationSchema,
  PublicSiteSettingsSchema,
  PublicFeedSchema,
  SessionDiscoverySchema,
  ProviderDiscoverySchema,
  PublicContentIndexSchema,
  BulkContentCommandSchema,
  BulkContentResultSchema,
} from "@nextpress/shared/api-contracts";
import {
  emailSchema,
  passwordSchema,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";
import {
  RichBlocksSchema,
  RichDocumentSchema,
} from "@nextpress/shared/content";
import {
  AdminDiscoveryResponseSchema,
  DiscoverySettingsSchema,
} from "@nextpress/shared/discovery-settings";
import {
  AdminHomepageReferencesSchema,
  AdminHomepageSettingsSchema,
  AnnouncementSettingsSchema,
  HomepageDraftPreviewSchema,
} from "@nextpress/shared/homepage-settings";
import {
  MediaMetadataSchema,
  ImageVariantSchema,
  MediaAssetSchema,
  MediaCollectionSchema,
  MediaDetailsSchema,
  MediaEditSchema,
  MediaUploadSchema,
  MediaFolderPageSchema,
  MediaFolderMutationSchema,
  MediaMoveSchema,
} from "@nextpress/shared/media";
import {
  RevisionActionSchema,
  RevisionInputSchema,
  RevisionListSchema,
  RevisionRecordSchema,
} from "@nextpress/shared/revisions";
import {
  SettingsResponseSchema,
  SettingsSavedSchema,
  SettingsUpdateSchema,
} from "@nextpress/shared/settings-contracts";
import { z } from "zod";

import { ROLES } from "@/lib/auth/roles";
import {
  PageSchema,
  PageUpdateSchema,
  TagCreateSchema,
  TagUpdateSchema,
  TagIdsSchema,
} from "@/lib/validation";
import { ExecutePrivateReleasesSchema } from "@/lib/validation/private-release";
import {
  WorkingAggregateEnvelopeSchema,
  WorkingAggregateSaveSchema,
} from "@/lib/validation/working-aggregate";

import { integer, parameter, schema } from "./openapi-builders";

import type { OpenAPIV3 } from "openapi-types";

export const string = { type: "string" } as const;
const boolean = { type: "boolean" } as const;
export const nullableString = { type: "string", nullable: true } as const;
const date = { type: "string", format: "date-time" } as const;

export const array = (
  items: OpenAPIV3.SchemaObject | OpenAPIV3.ReferenceObject,
) => ({ type: "array", items }) as const;

export function object(
  properties: Record<
    string,
    OpenAPIV3.SchemaObject | OpenAPIV3.ReferenceObject
  >,
  required = Object.keys(properties),
) {
  return {
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
  } as const;
}

const role = schema(z.enum(ROLES));
const roleRelation: OpenAPIV3.SchemaObject = {
  anyOf: [
    object({ name: string }),
    { type: "object", nullable: true, enum: [null] },
  ],
};
const userProperties = {
  id: string,
  email: string,
  name: nullableString,
  role: roleRelation,
  roleName: nullableString,
};
export const schemas: Record<string, OpenAPIV3.SchemaObject> = {
  PrivateDraft: schema(WorkingAggregateEnvelopeSchema),
  PrivateDraftSave: schema(WorkingAggregateSaveSchema.omit({ pageId: true })),
  ExecutePrivateReleases: schema(ExecutePrivateReleasesSchema),
  MediaUpload: schema(MediaUploadSchema),
  MediaFolderMutation: schema(MediaFolderMutationSchema),
  MediaMove: schema(MediaMoveSchema),
  RevisionInput: schema(RevisionInputSchema),
  RevisionAction: schema(RevisionActionSchema),
  RevisionList: schema(RevisionListSchema),
  RevisionRecord: schema(RevisionRecordSchema),
  BulkContentCommand: schema(BulkContentCommandSchema),
  BulkContentResult: schema(BulkContentResultSchema),
  MediaMetadata: schema(MediaMetadataSchema),
  ImageVariant: schema(ImageVariantSchema),
  MediaAsset: schema(MediaAssetSchema),
  MediaCollection: schema(MediaCollectionSchema),
  MediaFolderPage: schema(MediaFolderPageSchema),
  MediaDetails: schema(MediaDetailsSchema),
  MediaEdit: schema(MediaEditSchema),
  PublicContentIndex: schema(PublicContentIndexSchema),
  PublicMenus: schema(PublicMenusSchema),
  NavigationMenuList: schema(NavigationMenuListSchema),
  NavigationMenuMutation: schema(NavigationMenuMutationSchema),
  NavigationMenuResult: object({ id: string }),
  PageHierarchy: array(
    object({
      id: string,
      title: string,
      slug: string,
      layout: string,
      parentId: nullableString,
      siblingOrder: integer,
    }),
  ),
  PageHierarchyMutation: schema(PageHierarchyMutationSchema),
  PageHierarchyResult: object({
    id: string,
    parentId: nullableString,
    siblingOrder: integer,
  }),
  Health: object({ status: { type: "string", enum: ["ok"] } }),
  Error: schema(ApiErrorSchema),
  Success: object({ ok: { type: "boolean", enum: [true] } }),
  DeletedTag: object({ message: string }),
  Tag: schema(TagSchema),
  TagWithUsage: schema(TagWithUsageSchema),
  TagCreate: schema(TagCreateSchema),
  TagUpdate: schema(TagUpdateSchema),
  TagLinks: {
    anyOf: [schema(TagIdsSchema), object({ tagIds: schema(TagIdsSchema) })],
    description:
      "Array or object with required tagIds; IDs must be unique and refer to TAG taxonomies. An empty array clears assignments.",
  },
  RichBlocks: schema(RichBlocksSchema),
  RichDocument: schema(RichDocumentSchema),
  PageCreate: schema(PageSchema.extend({ type: z.literal("PAGE") })),
  PostCreate: schema(PageSchema.extend({ type: z.literal("POST") })),
  PageUpdate: schema(
    PageUpdateSchema.extend({ type: z.literal("PAGE").optional() }),
  ),
  PostUpdate: schema(
    PageUpdateSchema.extend({ type: z.literal("POST").optional() }),
  ),
  ContentRecord: schema(ContentRecordSchema),
  ContentList: schema(ContentListSchema),
  TaxonomyList: schema(TaxonomyListSchema),
  ParentOptions: array(
    object({ id: string, title: string, parentId: nullableString }),
  ),
  HomepageSelection: schema(HomepageSelectionSchema),
  PageDetail: schema(z.object({ item: EditorialPageSchema })),
  PostDetail: schema(z.object({ item: EditorialPostSchema })),
  PublicContent: schema(PublicContentSchema),
  // Summary cover is optional for consumer-first rollout; contains public URL/alt/dimensions only.
  PublicPostBatch: schema(PublicPostBatchSchema),
  PublicPostNeighbours: schema(PublicPostNeighboursSchema),
  PublicTaxonomyBatch: schema(PublicTaxonomyBatchSchema),
  PublicTagBatch: schema(PublicTagBatchSchema),
  PublicCategoryBatch: schema(PublicCategoryBatchSchema),
  PublicNavigation: schema(PublicNavigationSchema),
  PublicSiteSettings: schema(PublicSiteSettingsSchema),
  AdminHomepageSettings: schema(AdminHomepageSettingsSchema),
  AdminHomepageReferences: schema(AdminHomepageReferencesSchema),
  AnnouncementSettings: schema(AnnouncementSettingsSchema),
  DiscoverySettings: schema(DiscoverySettingsSchema),
  AdminDiscoverySettings: schema(AdminDiscoveryResponseSchema),
  PublicFeed: schema(PublicFeedSchema),
  HomepageDraftPreview: schema(HomepageDraftPreviewSchema),
  PublicHomepage: schema(PublicHomepageSchema),
  Appearance: schema(AppearanceSchema),
  AppearanceCatalog: schema(AppearanceCatalogSchema),
  SessionDiscovery: schema(SessionDiscoverySchema),
  ProviderDiscovery: schema(ProviderDiscoverySchema),
  UserCreate: object(
    {
      email: schema(emailSchema),
      name: { ...nullableString, maxLength: 200 },
      role,
      password: {
        ...schema(passwordSchema),
        writeOnly: true,
        description: `Optional credential password. Shared password policy: at least ${MIN_PASSWORD_LENGTH} Unicode code points, at most ${MAX_PASSWORD_LENGTH} UTF-16 units, no lone surrogates; never trimmed.`,
      },
    },
    ["email"],
  ),
  CreatedUser: object(userProperties),
  Users: array(
    object({
      ...userProperties,
      emailVerified: boolean,
      createdAt: date,
      updatedAt: date,
    }),
  ),
  RoleUpdate: object({ role }),
  UpdatedRole: object({ id: string, roleName: nullableString }),
  SettingsUpdate: schema(SettingsUpdateSchema),
  Settings: schema(SettingsResponseSchema),
  SettingsSaved: schema(SettingsSavedSchema),
};

export const id = parameter({
  name: "id",
  location: "path",
  value: string,
  description: "Resource ID; content GET also accepts a slug.",
});

export function listParameters(shape: Record<string, z.ZodType>) {
  return Object.entries(shape).map(([name, value]) =>
    parameter({
      name: name,
      location: "query",
      value: schema(value),
      description: "Duplicate parameters rejected.",
    }),
  );
}

export const pagination = [
  parameter({
    name: "page",
    location: "query",
    value: { ...integer, minimum: 1, maximum: 10000, default: 1 },
    description: "Single decimal integer; duplicate parameters rejected.",
  }),
  parameter({
    name: "limit",
    location: "query",
    value: { ...integer, minimum: 1, maximum: 100, default: 50 },
    description: "Single decimal integer; duplicate parameters rejected.",
  }),
];
export const mutationCodes = [401, 403, 413, 415, 429];
export const readScope =
  "Anonymous and SUBSCRIBER readers see PUBLISHED content with no future publishedAt. AUTHOR also sees own drafts; ADMIN and EDITOR see all content.";
export const writeScope =
  "ADMIN, EDITOR or AUTHOR. AUTHOR may update only owned content. Mutations require a trusted Origin and application/json; request body maximum 5,000,000 bytes.";
