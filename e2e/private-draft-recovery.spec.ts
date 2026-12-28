import {
  EditorialPageSchema,
  EditorialPostSchema,
  HomepageSelectionSchema,
} from "@nextpress/shared/api-contracts";
import { WorkingAggregateEnvelopeSchema } from "@nextpress/shared/working-aggregate";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

import { signInAsAdmin } from "./admin-session";
import { recoveryTargetFor } from "./private-draft-recovery-targets";

// Private drafts are admitted only by the guarded rehearsal runtime: a non-superuser runtime role
// plus NEXTPRESS_PRIVATE_DRAFT_REHEARSAL=enabled. The default E2E database runs as a superuser, so
// admission refuses (503 PRIVATE_DRAFT_DISABLED) and these cases must not run there.
const privateDraftRuntime =
  process.env.NEXTPRESS_E2E_PRIVATE_DRAFT_RUNTIME === "1";

const headers = {
  origin: "http://localhost:49201",
  "content-type": "application/json",
};

type EditorKind = "post" | "page" | "homepage";

type Target = {
  id: string;
  path: string;
  kind: EditorKind;
  liveTitle: string;
};

const savedTitle = "Recovered draft title";
const liveChangedTitle = "Live changed title";

// The Homepage is shared by the whole session, so its draft and live title are always restored.
test.describe.configure({ mode: "serial" });

for (const kind of ["post", "page", "homepage"] as const) {
  test.describe(`${kind} private draft recovery`, () => {
    test.skip(
      !privateDraftRuntime,
      "Requires the rehearsal runtime (NEXTPRESS_E2E_PRIVATE_DRAFT_RUNTIME=1)",
    );

    test("restores a saved draft into the editor without saving or publishing it", async ({
      page,
    }) => {
      await signInAsAdmin(page);
      const target = await createTarget(page, kind);
      await saveDraftTitle(page, target.id, savedTitle);

      await withCleanup(
        async () => {
          const writes = trackDraftWrites(page);
          await page.goto(target.path);
          const dialog = page.getByRole("dialog", {
            name: "Unsaved changes found",
          });
          await expect(dialog).toBeVisible();
          await expect(page.locator("#admin-content-editor")).toHaveAttribute(
            "inert",
            "",
          );

          await dialog
            .getByRole("button", { name: "Restore my draft", exact: true })
            .click();

          await expect(dialog).toBeHidden();
          await expect(titleField(page)).toHaveValue(savedTitle);
          expect(writes()).toEqual([]);
        },
        () => cleanUp(page, target),
      );
    });

    test("ignores Escape and cancelled discards, keeping the saved draft", async ({
      page,
    }) => {
      await signInAsAdmin(page);
      const target = await createTarget(page, kind);
      await saveDraftTitle(page, target.id, savedTitle);

      await withCleanup(
        async () => {
          const writes = trackDraftWrites(page);
          await page.goto(target.path);
          const dialog = page.getByRole("dialog", {
            name: "Unsaved changes found",
          });
          await expect(dialog).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(dialog).toBeVisible();

          await dialog
            .getByRole("button", { name: "Use current version", exact: true })
            .click();
          const confirmation = page.getByRole("dialog", {
            name: "Discard saved draft?",
          });
          await expect(
            confirmation.getByRole("button", { name: "Cancel", exact: true }),
          ).toBeFocused();
          await confirmation
            .getByRole("button", { name: "Cancel", exact: true })
            .click();

          await expect(confirmation).toBeHidden();
          await expect(dialog).toBeVisible();
          expect(writes()).toEqual([]);
        },
        () => cleanUp(page, target),
      );
    });

    test("discards the saved draft only after confirmation and shows the current version", async ({
      page,
    }) => {
      await signInAsAdmin(page);
      const target = await createTarget(page, kind);
      await saveDraftTitle(page, target.id, savedTitle);

      await withCleanup(
        async () => {
          const writes = trackDraftWrites(page);
          await page.goto(target.path);
          const dialog = page.getByRole("dialog", {
            name: "Unsaved changes found",
          });
          await expect(dialog).toBeVisible();
          await dialog
            .getByRole("button", { name: "Use current version", exact: true })
            .click();
          await page
            .getByRole("dialog", { name: "Discard saved draft?" })
            .getByRole("button", { name: "Discard draft", exact: true })
            .click();

          await expect(dialog).toBeHidden();
          await expect(titleField(page)).toHaveValue(target.liveTitle);
          expect(
            writes().filter((write) => write.startsWith("PUT")),
          ).toHaveLength(1);
        },
        () => cleanUp(page, target),
      );
    });

    test("explains a draft based on an older version and blocks saving until it is reset", async ({
      page,
    }) => {
      await signInAsAdmin(page);
      const target = await createTarget(page, kind);
      await saveDraftTitle(page, target.id, savedTitle);
      await setLiveTitle(page, target, liveChangedTitle);

      await withCleanup(
        async () => {
          await page.goto(target.path);
          const dialog = page.getByRole("dialog", {
            name: "Your draft is based on an older version",
          });
          await expect(dialog).toBeVisible();
          await expect(dialog).toContainText(
            `The ${kind} has been updated since then.`,
          );
          await expect(dialog).toContainText(
            "Which version would you like to continue editing?",
          );

          await dialog
            .getByRole("button", { name: "Restore my draft", exact: true })
            .click();

          // The route announcer is also an alert, so select the warning by its content.
          const warning = page
            .getByRole("alert")
            .filter({ hasText: "saving is blocked" });
          await expect(warning).toContainText(
            `older version of the ${kind}, so saving is blocked until the conflict is resolved`,
          );
          await expect(warning).toContainText(
            "Reset private draft to live source",
          );
          await expect(titleField(page)).toHaveValue(savedTitle);
          // The controller blocks the save, so the button that would save is disabled too.
          await expect(
            page.getByRole("button", {
              name: "Save private draft",
              exact: true,
            }),
          ).toBeDisabled();
        },
        () => cleanUp(page, target),
      );
    });
  });
}

function titleField(page: Page) {
  return page.getByRole("textbox", { name: "Title", exact: true });
}

/** Runs the body, then the cleanup. A failing cleanup is reported; it never hides the body's error. */
async function withCleanup(
  body: () => Promise<void>,
  cleanup: () => Promise<void>,
) {
  let bodyError: unknown;

  try {
    await body();
  } catch (error) {
    bodyError = error;
  }

  try {
    await cleanup();
  } catch (cleanupError) {
    if (bodyError !== undefined) {
      throw new AggregateError(
        [bodyError, cleanupError],
        "The test body and its cleanup both failed",
      );
    }

    throw cleanupError;
  }

  if (bodyError !== undefined) {
    throw bodyError;
  }
}

async function cleanUp(page: Page, target: Target) {
  // Restore the live title first: a reset captures the source version it runs against, and a later
  // title change would leave that reset draft behind the source (SOURCE_VERSION_CONFLICT on the next save).
  await setLiveTitle(page, target, target.liveTitle);
  await discardDraft(page, target.id);
}

/** Creates a Post or Page for the editor, or reads the shared Homepage record. */
async function createTarget(page: Page, kind: EditorKind): Promise<Target> {
  if (kind === "homepage") {
    const selection = await page.request.get("/api/pages?select=homepage");
    expect(selection.status()).toBe(200);
    const { id } = HomepageSelectionSchema.parse(await selection.json());

    if (!id) {
      throw new Error("The E2E Homepage record is missing");
    }

    return {
      id,
      path: "/admin/homepage",
      kind,
      liveTitle: await liveTitleOf(page, kind, id),
    };
  }

  // The owner-side runtime fixtures create these records; the restricted runtime role cannot insert Pages.
  const fixed = recoveryTargetFor(kind);

  return {
    id: fixed.id,
    path: `/admin/${kind}s/${fixed.id}`,
    kind,
    liveTitle: fixed.title,
  };
}

async function liveTitleOf(page: Page, kind: EditorKind, id: string) {
  const detail = await page.request.get(liveRoute(kind, id));
  expect(detail.status()).toBe(200);

  return parseEditorial(kind, (await detail.json()).item).title;
}

/** Posts and Pages use different editorial contracts; the schema follows the route. */
function parseEditorial(kind: EditorKind, item: unknown) {
  return kind === "post"
    ? EditorialPostSchema.parse(item)
    : EditorialPageSchema.parse(item);
}

function liveRoute(kind: EditorKind, id: string) {
  return kind === "post" ? `/api/post/${id}` : `/api/pages/${id}`;
}

/** Saves one private revision whose title differs from the live record. */
async function saveDraftTitle(page: Page, id: string, title: string) {
  const admission = WorkingAggregateEnvelopeSchema.parse(
    await (await page.request.get(`/api/private-drafts/${id}`)).json(),
  );

  const saved = await page.request.put(`/api/private-drafts/${id}`, {
    headers,
    data: {
      requestId: randomUUID(),
      expectedDraftVersion: admission.version,
      expectedSourceVersion: admission.sourceVersion,
      edit: {
        expectedVersion: admission.aggregate.baseVersion,
        expectedFingerprint: admission.aggregate.baseFingerprint,
        patch: { title },
      },
    },
  });
  expect(saved.status(), await saved.text()).toBe(200);
}

/** Resets the private draft to the live source, if one exists. */
async function discardDraft(page: Page, id: string) {
  const response = await page.request.get(`/api/private-drafts/${id}`);
  expect(response.status()).toBe(200);
  const envelope = WorkingAggregateEnvelopeSchema.parse(await response.json());

  if (envelope.version === 0) {
    return;
  }

  const reset = await page.request.put(`/api/private-drafts/${id}`, {
    headers,
    data: {
      requestId: randomUUID(),
      expectedDraftVersion: envelope.version,
      expectedSourceVersion:
        envelope.currentSourceVersion ?? envelope.sourceVersion,
      operation: "RESET",
      edit: {
        expectedVersion: envelope.aggregate.baseVersion,
        expectedFingerprint: envelope.aggregate.baseFingerprint,
        patch: {},
      },
    },
  });
  expect(reset.status()).toBe(200);
}

async function setLiveTitle(page: Page, target: Target, title: string) {
  const detail = await page.request.get(liveRoute(target.kind, target.id));
  expect(detail.status()).toBe(200);
  const { item } = await detail.json();

  const saved = await page.request.put(liveRoute(target.kind, target.id), {
    headers,
    data: {
      expectedVersion: parseEditorial(target.kind, item).workingVersion,
      title,
    },
  });
  expect(saved.status()).toBe(200);
}

/** Records every private draft write the editor sends after this call. */
function trackDraftWrites(page: Page) {
  const writes: string[] = [];

  page.on("request", (request) => {
    if (
      request.method() !== "GET" &&
      request.url().includes("/api/private-drafts/")
    ) {
      writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    }
  });

  return () => writes;
}
