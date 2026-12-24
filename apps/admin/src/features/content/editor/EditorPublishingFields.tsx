import PublicationDatePicker from "@/features/content/PublicationDatePicker/PublicationDatePicker";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Field, FormGrid12, Section, Select } from "@/ui/primitives";

/** Status, publication date and author for the publishing panel; `idPrefix` keeps ids unique per editor. */
export function EditorPublishingFields<Status extends string>({
  idPrefix,
  disabled,
  title,
  status,
  statusOptions,
  onStatusChangeAction,
  publishedAt,
  onPublishedAtChangeAction,
  authorName,
  showAuthor = true,
}: {
  idPrefix: string;
  disabled: boolean;
  title: string;
  status: Status;
  statusOptions: readonly { value: Status; label: string }[];
  onStatusChangeAction: (value: string) => void;
  publishedAt: string | null | undefined;
  onPublishedAtChangeAction: (value: string | null) => void;
  authorName: string | null | undefined;
  /** The Homepage has no author, so its panel leaves the author line out. */
  showAuthor?: boolean;
}) {
  const translate = useTranslations();

  return (
    <Section title={title}>
      <FormGrid12>
        <EditorStatusField
          idPrefix={idPrefix}
          disabled={disabled}
          status={status}
          options={statusOptions}
          onChangeAction={onStatusChangeAction}
        />
        <EditorPublicationDateField
          idPrefix={idPrefix}
          disabled={disabled}
          publishedAt={publishedAt}
          onChangeAction={onPublishedAtChangeAction}
        />
      </FormGrid12>
      {showAuthor && (
        <p className="mt-4 text-sm text-(--text-muted)">
          {translate("content.author")} ·{" "}
          {authorName ?? translate("content.unassigned")}
        </p>
      )}
    </Section>
  );
}

function EditorStatusField<Status extends string>({
  idPrefix,
  disabled,
  status,
  options,
  onChangeAction,
}: {
  idPrefix: string;
  disabled: boolean;
  status: Status;
  options: readonly { value: Status; label: string }[];
  onChangeAction: (value: string) => void;
}) {
  const translate = useTranslations();

  return (
    <Field
      label={translate("general.status")}
      htmlFor={`${idPrefix}-status`}
      span={12}
    >
      <Select
        id={`${idPrefix}-status`}
        disabled={disabled}
        fullWidth
        value={status}
        options={options}
        onChangeAction={onChangeAction}
      />
    </Field>
  );
}

function EditorPublicationDateField({
  idPrefix,
  disabled,
  publishedAt,
  onChangeAction,
}: {
  idPrefix: string;
  disabled: boolean;
  publishedAt: string | null | undefined;
  onChangeAction: (value: string | null) => void;
}) {
  const translate = useTranslations();

  return (
    <Field
      label={translate("publicationDate.date")}
      htmlFor={`${idPrefix}-published-at-datetime`}
      span={12}
    >
      <PublicationDatePicker
        id={`${idPrefix}-published-at`}
        disabled={disabled}
        value={publishedAt ?? null}
        onChange={onChangeAction}
      />
    </Field>
  );
}
