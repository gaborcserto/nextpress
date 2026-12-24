import {
  ApiErrorSchema,
  protectedSystemPageConflict,
  ContentRecordSchema,
} from "@nextpress/shared/api-contracts";
import { HomepageSettingsSchema } from "@nextpress/shared/homepage-settings";
import { HomepagePublicationNoticeSchema } from "@nextpress/shared/revisions";

import { localizedValidationIssue } from "@/lib/i18n/errors";
import { createAdminTranslations, type AdminLocale } from "@/lib/i18n/messages";
import { showToast } from "@/ui/utils";

import type { EditorImage } from "@nextpress/shared/media";
import type { PageDocument } from "@nextpress/shared/page-document";

import type { PublicationFields } from "../publication/publication-status";

// A background fetch must not replace the form's concurrency token.
export const recordSaveRevalidation = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
};

// A Homepage save returns its stored composition and what a publish removed from it, so the editor can show both.
const publicationAcknowledgementSchema = ContentRecordSchema.pick({
  status: true,
  publishedAt: true,
  workingVersion: true,
}).extend({
  homepageComposition: HomepageSettingsSchema.nullable().optional(),
  homepagePublication: HomepagePublicationNoticeSchema.nullable().optional(),
});

type PublicationAcknowledgement = ReturnType<
  typeof publicationAcknowledgementSchema.parse
>;
export type RecordSaveOutcome =
  | boolean
  | Omit<PublicationAcknowledgement, "workingVersion">;
type MediaFields = {
  cover?: EditorImage | null;
  gallery?: EditorImage[];
  pageDocument?: PageDocument | null;
};

export type RecordUpdate<T> = Omit<
  T,
  keyof PublicationFields | keyof MediaFields
> &
  Partial<PublicationFields> &
  MediaFields;

export function prepareRecordUpdate<T extends PublicationFields & MediaFields>(
  { status, publishedAt, cover, gallery, pageDocument, ...content }: T,
  loaded: PublicationFields & MediaFields,
): RecordUpdate<T> {
  return {
    ...content,
    ...(cover?.id !== loaded.cover?.id ? { cover } : {}),
    ...(JSON.stringify(gallery?.map(({ id }) => id)) !==
    JSON.stringify(loaded.gallery?.map(({ id }) => id))
      ? { gallery }
      : {}),
    ...(JSON.stringify(pageDocument) !== JSON.stringify(loaded.pageDocument)
      ? { pageDocument }
      : {}),
    ...(status !== loaded.status ? { status } : {}),
    ...((publishedAt ?? null) !== (loaded.publishedAt ?? null)
      ? { publishedAt }
      : {}),
  };
}

export async function readRecordUpdateResponse(response: Response) {
  if (!response.ok) {
    return {
      ok: false as const,
      status: response.status,
      issueCode: await readContentIssueCode(response),
    };
  }

  const acknowledgement = publicationAcknowledgementSchema.parse(
    await response.json(),
  );

  return { ok: true as const, acknowledgement };
}

async function readContentIssueCode(response: Response) {
  const parsed = ApiErrorSchema.safeParse(
    await response.json().catch(() => null),
  );

  return parsed.success
    ? (parsed.data.code ?? parsed.data.issues?.[0]?.code)
    : undefined;
}

export async function readRecordCreateResponse(response: Response) {
  return {
    ok: response.ok,
    status: response.status,
    issueCode: response.ok ? undefined : await readContentIssueCode(response),
  };
}

export function reportRecordSaveFailure(
  locale: AdminLocale,
  status: number,
  isEdit: boolean,
  issueCode?: string,
): void {
  const translate = createAdminTranslations(locale, "content");

  if (status === 401 || status === 403) {
    showToast(translate("saveForbidden"), "error");

    return;
  }

  if (status === 409) {
    showToast(
      translate(
        issueCode === protectedSystemPageConflict
          ? "protectedSystemPageConflict"
          : issueCode === "VERSION_CONFLICT"
            ? "saveConflict"
            : "saveFailed",
      ),
      "warning",
    );

    return;
  }

  if (status === 400 || status === 422) {
    showToast(localizedValidationIssue(locale, issueCode), "warning");

    return;
  }

  showToast(
    translate(isEdit ? "updateFailed" : "createFailed", { status }),
    "error",
  );
}
