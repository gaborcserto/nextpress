"use client";

import { TaxonomyListSchema } from "@nextpress/shared/api-contracts";
import { pluralCategory } from "@nextpress/shared/i18n";
import { slugify } from "@nextpress/shared/slugify";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { FaFolder, FaPlus, FaSave, FaTag, FaTimes } from "react-icons/fa";

import segmentedStyles from "@/features/media/MediaLibrary/MediaLibrary.module.css";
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
import { ListActionBar } from "@/ui/components/DataList/ListActionBar";
import ListFilters from "@/ui/components/DataList/ListFilters";
import {
  MobileSortControl,
  QuerySortableHeader,
} from "@/ui/components/DataList/SortableHeader";
import { EmptyState } from "@/ui/components/EmptyState";
import { RowActionButtons } from "@/ui/components/RowActionsMenu";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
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
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";
import { AdminPageLayout } from "@/ui/shell";
import { showToast } from "@/ui/utils";

import styles from "./TaxonomyScreen.module.css";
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
    {
      name: "usage",
      label: translate("taxonomy.filterUsage"),
      options: [
        { value: "", label: translate("taxonomy.usageAll") },
        { value: "unused", label: translate("taxonomy.usageUnused") },
      ],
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
    ["type", "q", "sort", "direction", "usage"],
    { type: "TAG" },
  );
  const isCategory = query.values.get("type") === "CATEGORY";
  const segmentsRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const container = segmentsRef.current;

    if (!container) {
      return;
    }

    const updateIndicator = () => {
      const active = container.querySelector<HTMLElement>(
        '[aria-current="page"]',
      );

      if (!active) {
        return;
      }

      container.style.setProperty("--indicator-left", active.offsetLeft + "px");
      container.style.setProperty(
        "--indicator-width",
        active.offsetWidth + "px",
      );
      container.dataset.indicatorReady = "true";
    };
    updateIndicator();

    if (typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(updateIndicator);
    observer.observe(container);
    container.querySelectorAll("a").forEach((link) => observer.observe(link));

    return () => observer.disconnect();
  }, [isCategory, locale]);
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

  const confirm = useConfirmDialog<ConfirmPayload>();
  const bulkConfirm = useConfirmDialog<{ ids: string[] }>();
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  // Selection only applies to rows still on screen after a reload.
  const visibleTagIds = new Set(items.map(({ id }) => id));
  const selectedTagIds = selectedIds.filter((id) => visibleTagIds.has(id));
  const allTagsSelected =
    items.length > 0 && selectedTagIds.length === items.length;

  function toggleTag(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked
        ? [...current.filter((value) => value !== id), id]
        : current.filter((value) => value !== id),
    );
  }

  function toggleAllTags(checked: boolean) {
    setSelectedIds(checked ? items.map(({ id }) => id) : []);
  }

  const onConfirmBulkDelete = () => {
    void bulkConfirm.run(async ({ ids }) => {
      const type = isCategory ? "CATEGORY" : "TAG";

      try {
        for (const id of ids) {
          await deleteTagAdminAction(id, type);
        }
      } finally {
        setSelectedIds([]);
        reload();
      }

      showToast(
        isCategory
          ? translate("taxonomy.categoryDeleted")
          : translate("taxonomy.tagDeleted"),
        "success",
      );
    });
  };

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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ListActionBar
            total={pagination.metadata?.total ?? items.length}
            itemLabel={listLabel}
            selectedCount={selectedTagIds.length}
            onClearAction={() => setSelectedIds([])}
            onDeleteAction={() => bulkConfirm.show({ ids: selectedTagIds })}
          />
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
      <div>
        <div
          className={`${styles.listSurface} shadow-(--shadow-rail) rounded-(--radius-surface)}`}
        >
          <DataListSurface reserveSpace>
            <ListFilters
              query={query}
              fields={fields}
              searchWidth="responsive"
              trailingControls={
                <nav
                  ref={segmentsRef}
                  className={`${segmentedStyles.segmented} ${styles.taxonomySegments}`}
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
                        className={`${segmentedStyles.segment} ${styles.taxonomySegment}`}
                        scroll={false}
                      >
                        {translate(label)}
                      </Link>
                    );
                  })}
                </nav>
              }
            >
              <input
                type="hidden"
                name="type"
                value={isCategory ? "CATEGORY" : "TAG"}
              />
            </ListFilters>
            {loading && !items.length ? (
              <DataListLoading reserveSpace label={listLabel} />
            ) : loadError ? (
              <div className="grid justify-items-start gap-3">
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
                <AdminButton onClick={reload} disabled={loading}>
                  {translate("general.actions.retry")}
                </AdminButton>
              </div>
            ) : (
              <>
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
                        <th scope="col" className="w-11">
                          <input
                            type="checkbox"
                            className="checkbox"
                            aria-label={translate("content.selectAllRows")}
                            checked={allTagsSelected}
                            disabled={items.length === 0}
                            onChange={(event) =>
                              toggleAllTags(event.target.checked)
                            }
                          />
                        </th>
                        {(["name", "slug", "usedCount"] as const).map(
                          (column) => (
                            <QuerySortableHeader
                              key={column}
                              column={column}
                              activeColumn={sortColumn}
                              direction={
                                sortDirection === "desc" ? "desc" : "asc"
                              }
                              onSortAction={query.onSortAction}
                            >
                              {column === "usedCount"
                                ? translate("general.navigation.posts")
                                : column === "name"
                                  ? translate("general.fields.name")
                                  : translate("general.fields.slug")}
                            </QuerySortableHeader>
                          ),
                        )}
                        <th scope="col">
                          <span className="sr-only">
                            {translate("general.actionsHeading")}
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody role="rowgroup">
                      {items.length ? (
                        items.map((tag) => (
                          <tr
                            key={tag.id}
                            role="row"
                            aria-selected={selectedTagIds.includes(tag.id)}
                            className={
                              selectedTagIds.includes(tag.id)
                                ? "bg-(--accent-soft)"
                                : undefined
                            }
                          >
                            <td role="cell" className="w-11">
                              <input
                                type="checkbox"
                                className="checkbox"
                                aria-label={translate("content.selectRow", {
                                  title: tag.name,
                                })}
                                checked={selectedTagIds.includes(tag.id)}
                                onChange={(event) =>
                                  toggleTag(tag.id, event.target.checked)
                                }
                              />
                            </td>
                            <td
                              role="cell"
                              className="admin-table-identity font-semibold"
                            >
                              <TruncatedText value={tag.name} />
                            </td>
                            <td role="cell">
                              <span
                                aria-hidden="true"
                                className="admin-cell-label"
                              >
                                {translate("general.fields.slug")}
                              </span>
                              <TruncatedText value={tag.slug} />
                            </td>
                            <td role="cell" className="tabular-nums">
                              <span
                                aria-hidden="true"
                                className="admin-cell-label"
                              >
                                {translate("general.navigation.posts")}
                              </span>
                              {tag.usedCount}
                              {tag.usedCount === 0 && (
                                <span className="admin-badge admin-badge-muted ms-2">
                                  {translate("taxonomy.unused")}
                                </span>
                              )}
                            </td>
                            <td role="cell" className="admin-table-actions">
                              <RowActionButtons
                                label={translate("content.rowActions", {
                                  title: tag.name,
                                })}
                                actions={[
                                  {
                                    key: "edit",
                                    label: translate("general.actions.edit"),
                                    onSelectAction: () => {
                                      setEditingTag(tag);
                                      setEditName(tag.name);
                                      setEditSlug(tag.slug);
                                      setError(null);
                                    },
                                  },
                                  {
                                    key: "delete",
                                    label: translate("general.actions.delete"),
                                    danger: true,
                                    disabled: Boolean(deletingId),
                                    onSelectAction: () => onAskDelete(tag),
                                  },
                                ]}
                              />
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr role="row" className="admin-table-empty">
                          <td role="cell" colSpan={5}>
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
              </>
            )}
          </DataListSurface>
        </div>
      </div>

      <DataListPagination heading={heading} pagination={pagination} />

      <AdminFormDialog
        open={createOpen}
        title={createLabel}
        pending={creating}
        onClose={closeCreateDialog}
        className="taxonomy-dialog"
      >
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
                  autoFocus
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
      </AdminFormDialog>

      <AdminFormDialog
        open={Boolean(editingTag)}
        title={
          isCategory
            ? translate("taxonomy.editCategory")
            : translate("taxonomy.editTag")
        }
        pending={savingEdit}
        onClose={closeEditDialog}
        className="taxonomy-dialog"
      >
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
                  autoFocus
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
      </AdminFormDialog>

      <ConfirmDialog
        open={bulkConfirm.open}
        error={bulkConfirm.error}
        title={
          isCategory
            ? translate("taxonomy.deleteCategory")
            : translate("taxonomy.deleteTag")
        }
        confirmLabel={translate("general.actions.delete")}
        confirmColor="error"
        loading={bulkConfirm.pending}
        onCancelAction={bulkConfirm.hide}
        onConfirmAction={onConfirmBulkDelete}
      >
        <p>
          {translate("content.bulkDeleteNamed", {
            count: bulkConfirm.payload?.ids.length ?? 0,
          })}
        </p>
      </ConfirmDialog>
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
