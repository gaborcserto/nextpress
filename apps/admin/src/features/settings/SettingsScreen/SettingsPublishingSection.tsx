import { PostListingModeSchema, PostsPerPageSchema } from "@nextpress/shared";

import { Field, Input, Section, Select } from "@/ui/primitives";

import type {
  SettingsFormValues,
  SettingsScreenState,
  SettingsText,
} from "./SettingsScreen.types";

type SettingsPublishingSectionProps = {
  form: SettingsFormValues;
  setForm: SettingsScreenState["setForm"];
  text: SettingsText;
};

// Listing mode and the number of posts per batch.
export function SettingsPublishingSection(
  props: SettingsPublishingSectionProps,
) {
  return (
    <div
      id="settings-publishing"
      data-slot="publishing"
      className="admin-settings-slot"
    >
      <Section
        title={props.text("publishing")}
        desc={props.text("publishingDescription")}
      >
        <div className="admin-settings-field-grid">
          <PostListingField {...props} />
          <PostsPerBatchField {...props} />
        </div>
      </Section>
    </div>
  );
}

function PostListingField({
  form,
  setForm,
  text,
}: SettingsPublishingSectionProps) {
  return (
    <Field label={text("listingMode")} htmlFor="post-listing-mode">
      <Select
        id="post-listing-mode"
        fullWidth
        value={form.postListingMode}
        options={[
          { value: "PAGINATION", label: text("pagination") },
          { value: "LOAD_MORE", label: text("loadMore") },
        ]}
        onChangeAction={(value) => {
          const parsed = PostListingModeSchema.safeParse(value);

          if (parsed.success) {
            setForm((current) => ({
              ...current,
              postListingMode: parsed.data,
            }));
          }
        }}
      />
    </Field>
  );
}

// An out-of-range batch size is flagged inline rather than silently clamped.
function PostsPerBatchField({
  form,
  setForm,
  text,
}: SettingsPublishingSectionProps) {
  const invalid = !PostsPerPageSchema.safeParse(form.postsPerPage).success;

  return (
    <Field label={text("postsPerBatch")} htmlFor="posts-per-page">
      <Input
        id="posts-per-page"
        type="number"
        fullWidth
        required
        min={1}
        max={50}
        step={1}
        hint={text("postsPerBatchHint")}
        error={invalid ? text("postsPerBatchError") : undefined}
        value={form.postsPerPage}
        onChange={(event) =>
          setForm((current) => ({
            ...current,
            postsPerPage:
              event.target.value === "" ? "" : event.target.valueAsNumber,
          }))
        }
      />
    </Field>
  );
}
