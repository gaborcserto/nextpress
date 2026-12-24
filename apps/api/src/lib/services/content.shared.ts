import { pageLayouts } from "@nextpress/shared/content";

import {
  ContentVersionConflictError,
  isSlugConflictError,
} from "@/lib/content-conflicts";
import {
  PageSchema,
  PageUpdateSchema,
  PublicationFieldsSchema,
  zodIssues,
  type ValidationIssue,
} from "@/lib/validation";

import { workingPersistenceFailure } from "./working-persistence-errors";

/** The Homepage is structural: its identity cannot be copied, deleted or moved to draft. */
export function isProtectedSystemPage(layout: string | null | undefined) {
  return layout === pageLayouts.home;
}

export class PageValidationError extends Error {
  constructor(public issues: ValidationIssue[]) {
    super("Validation failed");
    this.name = "PageValidationError";
  }
}

export class PageConflictError extends Error {
  constructor(
    message = "Slug already exists",
    public code?: string,
  ) {
    super(message);
    this.name = "PageConflictError";
  }
}

export class PageNotFoundError extends Error {
  constructor(message = "Page not found") {
    super(message);
    this.name = "PageNotFoundError";
  }
}

export function validateCreateBody(rawBody: unknown) {
  const res = PageSchema.safeParse(rawBody);

  if (!res.success) {
    const issues = zodIssues(res.error) ?? [
      { path: null, message: "Validation failed" },
    ];
    throw new PageValidationError(issues);
  }

  return res.data;
}

export function validateUpdateBody(rawBody: unknown) {
  const res = PageUpdateSchema.safeParse(rawBody);

  if (!res.success) {
    const issues = zodIssues(res.error) ?? [
      { path: null, message: "Validation failed" },
    ];
    throw new PageValidationError(issues);
  }

  return res.data;
}

export async function runWithContentConflictHandling<T>(
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ContentVersionConflictError) {
      throw new PageConflictError("Content changed; reload before saving");
    }

    if (isSlugConflictError(err)) {
      throw new PageConflictError();
    }

    // A concurrent Homepage creation or type change is caught by the partial unique index.
    if (workingPersistenceFailure(err) === "HOMEPAGE_CONFLICT") {
      throw new PageConflictError(
        "A Homepage page already exists. Edit the existing Homepage instead.",
      );
    }

    throw err;
  }
}

/** Validate the merged public identity when a partial update explicitly publishes. */
export function validatePublicationFields(fields: {
  title: string;
  slug: string;
}) {
  const result = PublicationFieldsSchema.safeParse(fields);

  if (!result.success) {
    throw new PageValidationError(
      zodIssues(result.error) ?? [
        { path: null, message: "Invalid publication fields" },
      ],
    );
  }
}
