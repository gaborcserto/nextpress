"use client";

import { TaxonomyListSchema } from "@nextpress/shared/api-contracts";
import { pluralCategory } from "@nextpress/shared/i18n";
import { slugify } from "@nextpress/shared/slugify";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import {
  FaEdit,
  FaFolder,
  FaPlus,
  FaSave,
  FaSyncAlt,
  FaTag,
  FaTimes,
  FaTrash,
} from "react-icons/fa";

import { useContentList } from "@/hooks/useContentList";
import { ApiRequestError, jsonFetcher } from "@/lib/api/client";
import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import {
  DataListLoading,
  DataListScrollableResults,
  DataListSurface,
} from "@/ui/components/DataList";
import DataListPagination from "@/ui/components/DataList/DataListPagination";
import ListFilters from "@/ui/components/DataList/ListFilters";
import {
  MobileSortControl,
  QuerySortableHeader,
} from "@/ui/components/DataList/SortableHeader";
import { EmptyState } from "@/ui/components/EmptyState";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import { useModalDialog } from "@/ui/hooks/useModalDialog";
import {
  AdminAsyncButton,
  AdminButton,
  Alert,
  ConfirmDialog,
  useConfirmDialog,
  FormGrid12,
  Field,
  Input,
} from "@/ui/primitives";
import { AdminDialogHeader } from "@/ui/primitives/AdminDialogHeader/AdminDialogHeader";
import { AdminPageLayout } from "@/ui/shell";
import { showToast } from "@/ui/utils";

import {
  createTagAction,
  deleteTagAdminAction,
  updateTagAdminAction,
} from "../tag.client";

type ConfirmPayload = { id: string; name: string; usedCount: number };

const taxonomyTypes = [
  { value: "TAG", label: "taxonomy.tags" },
  { value: "CATEGORY", label: "taxonomy.categories" },
] as const;

async function fetchTaxonomyList(url: string) {
  return TaxonomyListSchema.parse(await jsonFetcher<unknown>(url));
}

export function TaxonomyAccessDenied() {
  const translate = useTranslations("taxonomy");

  return <div role="alert">{translate("forbidden")}</div>;
}

export default function TaxonomyScreen() {
  const translate = useTranslations();
  const locale = useAdminLocale();
  const fields = [
    {
      name: "q",
      label: translate("general.search"),
      placeholder: translate("taxonomy.nameOrSlug"),
    },
  ];

  const {
    items,
    query,
    pagination,
    mutate,
    isLoading: loading,
    error: loadError,
  } = useContentList(
    "/api/admin/tags",
    fetchTaxonomyList,
    () => false,
    ["type", "q", "sort", "direction"],
    { type: "TAG" },
  );
  const isCategory = query.values.get("type") === "CATEGORY";
  const sortColumn = query.values.get("sort") ?? "name";
  const sortDirection = query.values.get("direction") ?? "asc";
  const heading = translate(
    isCategory ? "taxonomy.categories" : "taxonomy.tags",
  );
  const listLabel = heading.toLowerCase();
  const itemLabel = isCategory ? "category" : "tag";
  const createLabel = isCategory
    ? translate("taxonomy.createCategory")
    : translate("taxonomy.createTag");

  const taxonomyText = useTranslations("taxonomy");
  const empty = itemLabel;
  const searching = Boolean(query.values.get("q")?.trim());

  const [createOpen, setCreateOpen] = useState(false);
  const createDialogRef = useModalDialog(createOpen);
  const [name, setName] = useState("");
  const slug = slugify(name);

  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingTag, setEditingTag] = useState<
    (ConfirmPayload & { slug: string }) | null
  >(null);
  const [editName, setEditName] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const editDialogRef = useModalDialog(Boolean(editingTag));

  const confirm = useConfirmDialog<ConfirmPayload>();

  const reload = () => void mutate();

  const canCreate =
    name.trim().length > 0 && slug.trim().length > 0 && !creating;

  const onCreate = async () => {
    if (!canCreate || creatingRef.current) {
      return;
    }

    creatingRef.current = true;
    setCreating(true);
    setError(null);

    try {
      if (isCategory) {
        await jsonFetcher("/api/admin/tags", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), slug }),
        });
      } else {
        await createTagAction(name.trim());
      }

      setName("");
      setCreateOpen(false);
      reload();
      showToast(
        isCategory
          ? translate("taxonomy.categoryCreated")
          : translate("taxonomy.tagCreated"),
        "success",
      );
    } catch (e) {
      setError(
        translate(
          e instanceof ApiRequestError && e.status === 409
            ? "taxonomy.duplicateSlug"
            : apiErrorMessageKey(e, "taxonomy.createError"),
          {
            item: translate(isCategory ? "taxonomy.category" : "taxonomy.tag"),
          },
        ),
      );
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const onAskDelete = (t: ConfirmPayload) => {
    confirm.show({ id: t.id, name: t.name, usedCount: t.usedCount });
  };

  async function saveTagEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingTag || !editName.trim() || !editSlug.trim() || savingEdit) {
      return;
    }

    setSavingEdit(true);
    setError(null);

    try {
      await updateTagAdminAction(editingTag.id, {
        name: editName.trim(),
        slug: slugify(editSlug),
      });
      setEditingTag(null);
      reload();
      showToast(
        isCategory
          ? translate("taxonomy.categoryUpdated")
          : translate("taxonomy.tagUpdated"),
        "success",
      );
    } catch (cause) {
      setError(translate(apiErrorMessageKey(cause, "taxonomy.updateError")));
    } finally {
      setSavingEdit(false);
    }
  }

  const onConfirmDelete = () => {
    void confirm.run(async ({ id }) => {
      setDeletingId(id);

      try {
        await deleteTagAdminAction(id, isCategory ? "CATEGORY" : "TAG");
        reload();
        showToast(
          isCategory
            ? translate("taxonomy.categoryDeleted")
            : translate("taxonomy.tagDeleted"),
          "success",
        );
      } catch (error) {
        if (
          isCategory &&
          error instanceof ApiRequestError &&
          error.status === 409
        ) {
          throw new Error(translate("taxonomy.deleteConflict"));
        }

        throw new Error(
          translate(apiErrorMessageKey(error, "taxonomy.deleteError"), {
            item: translate(isCategory ? "taxonomy.category" : "taxonomy.tag"),
          }),
        );
      } finally {
        setDeletingId(null);
      }
    });
  };

  function closeCreateDialog() {
    if (!creatingRef.current) {
      setCreateOpen(false);
      setName("");
      setError(null);
    }
  }

  function closeEditDialog() {
    if (!savingEdit) {
      setEditingTag(null);
      setError(null);
    }
  }

  return (
    <AdminPageLayout
      title={translate("taxonomy.title")}
      description={translate("taxonomy.description")}
      actions={
        <div className="flex flex-wrap gap-2">
          <AdminButton variant="ghost" onClick={reload} disabled={loading}>
            <FaSyncAlt aria-hidden="true" />
            {translate("general.actions.refresh")}
          </AdminButton>
          <AdminButton
            aria-label={createLabel}
            icon={FaPlus}
            color="primary"
            onClick={() => setCreateOpen(true)}
          >
            {createLabel}
          </AdminButton>
        </div>
      }
    >
      <div className="admin-tab-stack">
        <nav
          className="admin-taxonomy-tabs"
          aria-label={translate("taxonomy.sections")}
        >
          {taxonomyTypes.map(({ value, label }) => {
            const active = (isCategory ? "CATEGORY" : "TAG") === value;
            const params = new URLSearchParams(query.values);
            params.set("type", value);
            params.delete("page");

            return (
              <Link
                key={value}
                href={`/admin/taxonomy?${params}`}
                aria-current={active ? "page" : undefined}
                scroll={false}
              >
                {translate(label)}
              </Link>
            );
          })}
        </nav>
        {loading && !items.length ? (
          <DataListLoading reserveSpace label={listLabel} />
        ) : loadError ? (
          <Alert
            status="error"
            message={
              loadError instanceof ApiRequestError &&
              (loadError.status === 401 || loadError.status === 403)
                ? translate("taxonomy.admissionRequired")
                : translate(
                    isCategory
                      ? "taxonomy.categoryLoadError"
                      : "taxonomy.tagLoadError",
                  )
            }
          />
        ) : (
          <DataListSurface
            reserveSpace
            pendingLabel={loading ? listLabel : undefined}
          >
            <ListFilters query={query} fields={fields} searchWidth="responsive">
              <input
                type="hidden"
                name="type"
                value={isCategory ? "CATEGORY" : "TAG"}
              />
            </ListFilters>
            <MobileSortControl
              label={translate("general.sortBy")}
              directionLabel={translate("general.changeSortDirection")}
              options={[
                { value: "name", label: translate("general.fields.name") },
                { value: "slug", label: translate("general.fields.slug") },
                {
                  value: "usedCount",
                  label: translate("general.navigation.posts"),
                },
              ]}
              value={sortColumn}
              direction={sortDirection === "desc" ? "desc" : "asc"}
              onFieldAction={query.onSortFieldAction}
              onDirectionAction={() => query.onSortAction(sortColumn)}
            />
            <DataListScrollableResults>
              <table
                className="table admin-responsive-table admin-bounded-table"
                role="table"
                aria-label={heading}
              >
                <thead role="rowgroup">
                  <tr role="row">
                    {(["name", "slug", "usedCount"] as const).map((column) => (
                      <QuerySortableHeader
                        key={column}
                        column={column}
                        activeColumn={sortColumn}
                        direction={sortDirection === "desc" ? "desc" : "asc"}
                        onSortAction={query.onSortAction}
                      >
                        {column === "usedCount"
                          ? translate("general.navigation.posts")
                          : column === "name"
                            ? translate("general.fields.name")
                            : translate("general.fields.slug")}
                      </QuerySortableHeader>
                    ))}
                    <th scope="col" className="text-right">
                      {translate("general.actionsHeading")}
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {items.length ? (
                    items.map((tag) => (
                      <tr key={tag.id} role="row">
                        <td
                          role="cell"
                          className="admin-table-identity font-semibold"
                        >
                          <TruncatedText value={tag.name} />
                        </td>
                        <td role="cell">
                          <span aria-hidden="true" className="admin-cell-label">
                            {translate("general.fields.slug")}
                          </span>
                          <TruncatedText value={tag.slug} />
                        </td>
                        <td role="cell" className="tabular-nums">
                          <span aria-hidden="true" className="admin-cell-label">
                            {translate("general.navigation.posts")}
                          </span>
                          {tag.usedCount}
                        </td>
                        <td role="cell" className="admin-table-actions">
                          <div className="flex justify-end">
                            <AdminButton
                              icon={FaEdit}
                              size="sm"
                              variant="ghost"
                              aria-label={translate(
                                isCategory
                                  ? "taxonomy.editCategoryNamed"
                                  : "taxonomy.editTagNamed",
                                { name: tag.name },
                              )}
                              title={translate(
                                isCategory
                                  ? "taxonomy.editCategoryNamed"
                                  : "taxonomy.editTagNamed",
                                { name: tag.name },
                              )}
                              onClick={() => {
                                setEditingTag(tag);
                                setEditName(tag.name);
                                setEditSlug(tag.slug);
                                setError(null);
                              }}
                            >
                              {translate("general.actions.edit")}
                            </AdminButton>
                            <AdminAsyncButton
                              icon={FaTrash}
                              size="sm"
                              color="error"
                              variant="ghost"
                              loading={deletingId === tag.id}
                              disabled={Boolean(deletingId)}
                              aria-label={translate(
                                isCategory
                                  ? "taxonomy.deleteCategoryNamed"
                                  : "taxonomy.deleteTagNamed",
                                { name: tag.name },
                              )}
                              title={translate(
                                isCategory
                                  ? "taxonomy.deleteCategoryNamed"
                                  : "taxonomy.deleteTagNamed",
                                { name: tag.name },
                              )}
                              onClick={() => onAskDelete(tag)}
                            >
                              {translate("general.actions.delete")}
                            </AdminAsyncButton>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr role="row" className="admin-table-empty">
                      <td role="cell" colSpan={4}>
                        <EmptyState
                          variant="plain"
                          icon={isCategory ? FaFolder : FaTag}
                          heading={
                            searching
                              ? taxonomyText(`${empty}.noMatches`)
                              : taxonomyText(`${empty}.heading`)
                          }
                          description={
                            searching
                              ? taxonomyText("searchHint")
                              : taxonomyText(`${empty}.description`)
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </DataListScrollableResults>
          </DataListSurface>
        )}
      </div>

      <DataListPagination heading={heading} pagination={pagination} />

      <dialog
        ref={createDialogRef}
        className="admin-dialog taxonomy-dialog"
        aria-labelledby="create-tag-title"
        onCancel={(event) => {
          event.preventDefault();
          closeCreateDialog();
        }}
      >
        <AdminDialogHeader
          title={createLabel}
          titleId="create-tag-title"
          closeLabel={translate("general.closeDialog")}
          disabled={creating}
          onClose={closeCreateDialog}
        />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate();
          }}
        >
          <fieldset disabled={creating}>
            <FormGrid12>
              <Field
                label={translate("general.fields.name")}
                htmlFor="tag-name"
                span={12}
              >
                <Input
                  id="tag-name"
                  fullWidth
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </Field>
              <Field
                label={translate("general.fields.slug")}
                htmlFor="tag-slug"
                hint={translate("taxonomy.generatedSlug")}
                span={12}
              >
                <Input id="tag-slug" fullWidth value={slug} readOnly />
              </Field>
            </FormGrid12>
            <Alert status="error" message={error} className="mt-3" />
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <AdminButton variant="ghost" onClick={closeCreateDialog}>
                <FaTimes aria-hidden="true" />
                {translate("general.actions.cancel")}
              </AdminButton>
              <AdminAsyncButton
                type="submit"
                color="primary"
                disabled={!canCreate}
                loading={creating}
                icon={FaSave}
              >
                {createLabel}
              </AdminAsyncButton>
            </div>
          </fieldset>
        </form>
      </dialog>

      <dialog
        ref={editDialogRef}
        className="admin-dialog taxonomy-dialog"
        aria-labelledby="edit-tag-title"
        onCancel={(event) => {
          event.preventDefault();
          closeEditDialog();
        }}
      >
        <AdminDialogHeader
          title={
            isCategory
              ? translate("taxonomy.editCategory")
              : translate("taxonomy.editTag")
          }
          titleId="edit-tag-title"
          closeLabel={translate("general.closeDialog")}
          disabled={savingEdit}
          onClose={closeEditDialog}
        />
        <form onSubmit={saveTagEdit}>
          <fieldset disabled={savingEdit}>
            <FormGrid12>
              <Field
                label={translate("general.fields.name")}
                htmlFor="edit-tag-name"
                span={12}
              >
                <Input
                  id="edit-tag-name"
                  fullWidth
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  required
                />
              </Field>
              <Field
                label={translate("general.fields.slug")}
                htmlFor="edit-tag-slug"
                span={12}
              >
                <Input
                  id="edit-tag-slug"
                  fullWidth
                  value={editSlug}
                  onChange={(event) => setEditSlug(slugify(event.target.value))}
                  required
                />
              </Field>
            </FormGrid12>
            <Alert status="error" message={error} className="mt-3" />
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <AdminButton variant="ghost" onClick={closeEditDialog}>
                <FaTimes aria-hidden="true" />
                {translate("general.actions.cancel")}
              </AdminButton>
              <AdminAsyncButton
                type="submit"
                color="primary"
                disabled={!editName.trim() || !editSlug.trim()}
                loading={savingEdit}
                icon={FaSave}
              >
                {translate("general.actions.saveChanges")}
              </AdminAsyncButton>
            </div>
          </fieldset>
        </form>
      </dialog>

      <ConfirmDialog
        open={confirm.open}
        error={confirm.error}
        title={
          isCategory
            ? translate("taxonomy.deleteCategory")
            : translate("taxonomy.deleteTag")
        }
        confirmLabel={translate("general.actions.delete")}
        confirmColor="error"
        loading={confirm.pending}
        onCancelAction={confirm.hide}
        onConfirmAction={onConfirmDelete}
      >
        {confirm.payload ? (
          <>
            <p>
              {translate("taxonomy.deleteNamed", {
                name: confirm.payload.name,
              })}
            </p>
            {isCategory ? (
              <p className="mt-2">{translate("taxonomy.categoryDeleteHint")}</p>
            ) : (
              <p className="mt-2">
                {translate(
                  pluralCategory(locale, confirm.payload.usedCount) === "one"
                    ? "taxonomy.deleteTagUsedOne"
                    : "taxonomy.deleteTagUsedOther",
                  { count: confirm.payload.usedCount },
                )}
              </p>
            )}
          </>
        ) : null}
      </ConfirmDialog>
    </AdminPageLayout>
  );
}
