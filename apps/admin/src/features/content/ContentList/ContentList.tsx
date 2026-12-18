"use client";

import {
  SessionDiscoverySchema,
  TaxonomyListSchema,
} from "@nextpress/shared/api-contracts";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FaPlus } from "react-icons/fa";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { RelativeTime } from "@/lib/settings/admin-date-time";
import {
  DataListEmptyRow,
  DataListLoading,
  DataListSurface,
} from "@/ui/components/DataList";
import DataListPagination from "@/ui/components/DataList/DataListPagination";
import { ListActionBar } from "@/ui/components/DataList/ListActionBar";
import ListFilters from "@/ui/components/DataList/ListFilters";
import {
  MobileSortControl,
  QuerySortableHeader,
} from "@/ui/components/DataList/SortableHeader";
import { RowActionButtons } from "@/ui/components/RowActionsMenu";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import {
  AdminButton,
  Alert,
  ConfirmDialog,
  LinkIconButton,
  Select,
  useConfirmDialog,
} from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";
import { showToast } from "@/ui/utils";

import { ContentBulkNotice, buildBulkNotice } from "./ContentBulkNotice";
import styles from "./ContentList.module.css";
import ListDate from "./ListDate";
import { publicationLabels } from "../publication/publication-status";
import { StatusPill } from "../publication/StatusPill";

import type { BulkContentCommand } from "@nextpress/shared/api-contracts";

import type { RowAction } from "@/ui/components/RowActionsMenu";

import type { BulkNotice } from "./ContentBulkNotice";
import type { ContentListItem, ContentListProps } from "./ContentList.types";

type ConfirmPayload = { id: string; title: string };
type BulkConfirmPayload = { ids: string[] };
type BulkStatusPayload = { action: "publish" | "draft"; ids: string[] };
type TagOption = { id: string; slug: string; name: string };

function toFilterOptions(tags: TagOption[]) {
  return tags.map(({ slug, name }) => ({ value: slug, label: name }));
}

/**
 * Reusable admin list view for content items (Pages, Posts, etc.).
 * Renders the Admin content table with optional columns.
 *
 * Layout/behavior is loosely inspired by the WordPress admin lists.
 */
export default function ContentList({
  heading,
  createHref,
  createLabel,
  editHrefAction,
  items,
  isLoading = false,
  error,
  pagination,
  query,
  pageTypes,
  onRetryAction,
  deletingId,
  onDeleteAction,
  onBulkAction,
  onDuplicateAction,
  supportsTags = false,
}: ContentListProps) {
  const translate = useTranslations();
  const router = useRouter();
  const { number } = useFormatter();

  const { data: account } = useSWR("/api/discovery/session", async (url) =>
    SessionDiscoverySchema.parse(await jsonFetcher<unknown>(url)),
  );
  const { data: taxonomyOptions = { TAG: [], CATEGORY: [] } } = useSWR<{
    TAG: TagOption[];
    CATEGORY: TagOption[];
  }>(
    heading === "Posts" ? "/api/admin/tags?type=TAG&type=CATEGORY" : null,
    async () => {
      const loadType = async (type: "TAG" | "CATEGORY") => {
        const first = TaxonomyListSchema.parse(
          await jsonFetcher<unknown>(`/api/admin/tags?type=${type}&limit=100`),
        );

        const pages = await Promise.all(
          Array.from({ length: Math.max(0, first.pages - 1) }, (_, index) =>
            jsonFetcher<unknown>(
              `/api/admin/tags?type=${type}&limit=100&page=${index + 2}`,
            ).then((response) => TaxonomyListSchema.parse(response)),
          ),
        );

        return [...first.items, ...pages.flatMap((page) => page.items)].map(
          ({ id, slug, name }) => ({ id, slug, name }),
        );
      };

      const [tags, categories] = await Promise.all([
        loadType("TAG"),
        loadType("CATEGORY"),
      ]);

      return { TAG: tags, CATEGORY: categories };
    },
  );
  const role = account?.user?.role;
  const authorLabel = translate("content.author");
  const unassignedAuthorLabel = translate("content.unassigned");
  const emptyListLabel = translate("content.noItemsFound");
  const canDelete = role === "ADMIN" || role === "EDITOR";
  const confirm = useConfirmDialog<ConfirmPayload>();
  const bulkConfirm = useConfirmDialog<BulkConfirmPayload>();
  const bulkStatusConfirm = useConfirmDialog<BulkStatusPayload>();
  const bulkTagConfirm = useConfirmDialog<BulkConfirmPayload>();
  const [bulkTagId, setBulkTagId] = useState("");
  const [bulkNotice, setBulkNotice] = useState<BulkNotice | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  // Selection only applies to rows that are still on screen after a reload.
  const visibleIds = new Set(items.map(({ id }) => id));
  const selected = selectedIds.filter((id) => visibleIds.has(id));
  const allSelected = items.length > 0 && selected.length === items.length;
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selected.length > 0 && !allSelected;
    }
  }, [selected.length, allSelected]);

  const fields = [
    {
      name: "q",
      label: translate("general.search"),
      placeholder: translate("content.searchPlaceholder"),
    },
    {
      name: "status",
      label: translate("general.status"),
      options: [
        { value: "", label: translate("content.allStatuses") },
        ...Object.entries(publicationLabels).map(([value, label]) => ({
          value,
          label: translate(label),
        })),
      ],
    },
    ...(pageTypes
      ? [
          {
            name: "pageType",
            label: translate("pages.type"),
            options: [
              { value: "", label: translate("content.allPageTypes") },
              ...Object.entries(pageTypes).map(([value, label]) => ({
                value,
                label,
              })),
            ],
          },
        ]
      : [
          {
            name: "tag",
            label: translate("taxonomy.tag"),
            options: [
              { value: "", label: translate("content.anyTag") },
              ...toFilterOptions(taxonomyOptions.TAG),
            ],
          },
          {
            name: "category",
            label: translate("taxonomy.category"),
            options: [
              { value: "", label: translate("content.anyCategory") },
              ...toFilterOptions(taxonomyOptions.CATEGORY),
            ],
          },
        ]),
  ];
  const sortColumn = query?.values.get("sort") ?? "updatedAt";
  const sortDirection = query?.values.get("direction") ?? "desc";

  const sortable = (column: string, label: string, className?: string) =>
    query ? (
      <QuerySortableHeader
        className={className}
        column={column}
        activeColumn={sortColumn}
        direction={sortDirection === "asc" ? "asc" : "desc"}
        onSortAction={query.onSortAction}
      >
        {label}
      </QuerySortableHeader>
    ) : (
      <th scope="col" className={className}>
        {label}
      </th>
    );

  const askDelete = (id: string, title: string) => confirm.show({ id, title });

  const confirmDelete = () => {
    if (!onDeleteAction) {
      return;
    }

    void confirm.run(({ id }) => onDeleteAction(id));
  };

  const askBulkDelete = () => bulkConfirm.show({ ids: selected });

  function rowActions(item: ContentListItem): RowAction[] {
    const actions: RowAction[] = [
      {
        key: "edit",
        label: translate("general.actions.edit"),
        onSelectAction: () => router.push(editHrefAction(item.id)),
      },
    ];

    if (onDuplicateAction) {
      const systemLocked = item.systemPage === true;

      actions.push({
        key: "duplicate",
        label: translate("content.duplicate"),
        disabled: systemLocked || duplicatingId === item.id,
        disabledReason: systemLocked
          ? translate("content.systemDuplicateDisabled")
          : undefined,
        onSelectAction: () => void duplicateItem(item),
      });
    }

    if (onDeleteAction && canDelete) {
      const systemLocked = item.canDelete === false;

      actions.push({
        key: "delete",
        label: translate("general.actions.delete"),
        danger: true,
        disabled: systemLocked || deletingId === item.id,
        disabledReason: systemLocked
          ? translate("content.systemDeleteDisabled")
          : undefined,
        onSelectAction: () => askDelete(item.id, item.title),
      });
    }

    return actions;
  }

  async function duplicateItem(item: ContentListItem) {
    if (!onDuplicateAction) {
      return;
    }

    setDuplicatingId(item.id);

    try {
      const copyId = await onDuplicateAction(item.id);

      showToast(translate("content.duplicated"), "success");
      router.push(editHrefAction(copyId));
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : translate("content.duplicateError"),
        "error",
      );
    } finally {
      setDuplicatingId(null);
    }
  }

  function bulkItems(ids: readonly string[]) {
    return items
      .filter(({ id }) => ids.includes(id))
      .map(({ id, workingVersion }) => ({
        id,
        expectedVersion: workingVersion,
      }));
  }

  async function applyBulkCommand(command: BulkContentCommand) {
    if (!onBulkAction) {
      return;
    }

    const result = await onBulkAction(command);

    setBulkNotice(buildBulkNotice(result, items, translate));
    setSelectedIds([]);
  }

  const askBulkStatus = (action: BulkStatusPayload["action"]) =>
    bulkStatusConfirm.show({ action, ids: selected });

  const confirmBulkStatus = () => {
    void bulkStatusConfirm.run(({ action, ids }) =>
      applyBulkCommand({ action, items: bulkItems(ids) }),
    );
  };

  const askBulkTag = () => {
    setBulkTagId("");
    bulkTagConfirm.show({ ids: selected });
  };

  const confirmBulkTag = () => {
    void bulkTagConfirm.run(async ({ ids }) => {
      if (!bulkTagId) {
        throw new Error(translate("content.bulkTagRequired"));
      }

      await applyBulkCommand({
        action: "addTag",
        tagId: bulkTagId,
        items: bulkItems(ids),
      });
    });
  };

  const confirmBulkDelete = () => {
    if (!onDeleteAction) {
      return;
    }

    void bulkConfirm.run(async ({ ids }) => {
      for (const id of ids) {
        await onDeleteAction(id);
      }

      setSelectedIds([]);
    });
  };

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((current) =>
      checked
        ? [...current.filter((value) => value !== id), id]
        : current.filter((value) => value !== id),
    );
  }

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? items.map(({ id }) => id) : []);
  }

  const total = pagination?.metadata?.total ?? items.length;

  return (
    <AdminPageLayout
      title={heading}
      actions={
        <div className={styles.actions}>
          <ListActionBar
            total={total}
            counts={pagination?.metadata?.counts}
            itemLabel={heading.toLowerCase()}
            selectedCount={selected.length}
            onClearAction={() => setSelectedIds([])}
            onPublishAction={
              onBulkAction ? () => askBulkStatus("publish") : undefined
            }
            onDraftAction={
              onBulkAction ? () => askBulkStatus("draft") : undefined
            }
            onAddTagAction={
              onBulkAction && supportsTags ? askBulkTag : undefined
            }
            onDeleteAction={
              onDeleteAction && canDelete ? askBulkDelete : undefined
            }
            busy={bulkStatusConfirm.pending || bulkTagConfirm.pending}
          />
          <LinkIconButton
            href={createHref}
            color="primary"
            icon={FaPlus}
            aria-label={createLabel}
          >
            {createLabel}
          </LinkIconButton>
        </div>
      }
    >
      {bulkNotice && (
        <ContentBulkNotice
          notice={bulkNotice}
          dismissLabel={translate("content.dismissNotice")}
          onDismissAction={() => setBulkNotice(null)}
        />
      )}
      {error && (
        <div className="space-y-3">
          <Alert status="error" message={error} />
          {onRetryAction && (
            <AdminButton onClick={onRetryAction}>
              {translate("general.actions.retry")}
            </AdminButton>
          )}
        </div>
      )}
      {isLoading && !items.length ? (
        <DataListLoading reserveSpace label={heading.toLowerCase()} />
      ) : (
        !error && (
          <div className={styles.listSurface}>
            <DataListSurface
              adaptive
              reserveSpace
              pendingLabel={isLoading ? heading.toLowerCase() : undefined}
            >
              {query && (
                <ListFilters
                  query={query}
                  fields={fields}
                  searchWidth="responsive"
                  trailingControls={
                    <MobileSortControl
                      className="admin-content-sort"
                      label={translate("content.sortBy")}
                      directionLabel={translate("content.changeSortDirection")}
                      options={[
                        {
                          value: "title",
                          label: translate("general.fields.title"),
                        },
                        {
                          value: "slug",
                          label: translate("general.fields.slug"),
                        },
                        { value: "author", label: authorLabel },
                        {
                          value: "updatedAt",
                          label: translate("general.updatedAt"),
                        },
                      ]}
                      value={sortColumn}
                      direction={sortDirection === "asc" ? "asc" : "desc"}
                      onFieldAction={query.onSortFieldAction}
                      onDirectionAction={() => query.onSortAction(sortColumn)}
                    />
                  }
                />
              )}
              <table
                className={`table admin-responsive-table admin-content-table ${styles.table} w-full`}
                role="table"
                aria-label={heading}
              >
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" className={styles.checkHeader}>
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        className={styles.checkbox}
                        aria-label={translate("content.selectAllRows")}
                        checked={allSelected}
                        disabled={items.length === 0}
                        onChange={(event) => toggleAll(event.target.checked)}
                      />
                    </th>
                    {sortable("title", translate("general.fields.title"))}
                    <th scope="col">{translate("general.status")}</th>
                    {sortable("author", authorLabel, "admin-content-secondary")}
                    {sortable("updatedAt", translate("general.updatedAt"))}
                    <th scope="col" className={styles.actionsCell}>
                      <span className="sr-only">
                        {translate("general.actionsHeading")}
                      </span>
                    </th>
                  </tr>
                </thead>

                <tbody role="rowgroup">
                  {items.length ? (
                    items.map((item) => {
                      const isSelected = selected.includes(item.id);
                      const authorName = item.authorName || null;

                      return (
                        <tr
                          key={item.id}
                          role="row"
                          aria-selected={isSelected}
                          className={
                            isSelected ? styles.selectedRow : undefined
                          }
                        >
                          <td role="cell" className={styles.checkCell}>
                            <input
                              type="checkbox"
                              className={styles.checkbox}
                              aria-label={translate("content.selectRow", {
                                title: item.title,
                              })}
                              checked={isSelected}
                              onChange={(event) =>
                                toggleRow(item.id, event.target.checked)
                              }
                            />
                          </td>
                          <th
                            scope="row"
                            role="rowheader"
                            className="admin-table-identity"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <TruncatedText
                                className="max-w-[32rem] font-semibold"
                                href={editHrefAction(item.id)}
                                value={item.title}
                              />
                              {item.systemPage && (
                                <span className="admin-badge admin-badge-info shrink-0">
                                  {translate("content.systemPage")}
                                </span>
                              )}
                            </div>
                            <div className="flex min-w-0 items-baseline gap-1 text-sm text-(--text-muted)">
                              <TruncatedText
                                value={item.publicPath ?? `/${item.slug}`}
                              />
                              {item.typeLabel && (
                                <span className="shrink-0">
                                  &middot; {item.typeLabel}
                                </span>
                              )}
                            </div>
                          </th>

                          <td role="cell">
                            <span
                              className="admin-cell-label"
                              aria-hidden="true"
                            >
                              {translate("general.status")}
                            </span>
                            <StatusPill status={item.publicationState} />
                            <div className="admin-publication-timing">
                              {item.publicationState === "PUBLISHED" && (
                                <div>
                                  <ListDate value={item.publishedAt} />
                                </div>
                              )}
                              {item.scheduledAt && (
                                <div>
                                  <ListDate value={item.scheduledAt} />
                                </div>
                              )}
                              {item.publicationState === "DRAFT" && (
                                <p className={styles.statusNote}>
                                  {translate("content.notPublished")}
                                </p>
                              )}
                            </div>
                          </td>

                          <td
                            role="cell"
                            className="admin-content-author admin-content-secondary"
                          >
                            <span
                              className="admin-cell-label"
                              aria-hidden="true"
                            >
                              {authorLabel}
                            </span>
                            {authorName ? (
                              <TruncatedText value={authorName} />
                            ) : (
                              <span
                                className="text-(--text-muted)"
                                aria-label={unassignedAuthorLabel}
                              >
                                —
                              </span>
                            )}
                          </td>

                          <td role="cell" className={styles.modified}>
                            <span
                              className="admin-cell-label"
                              aria-hidden="true"
                            >
                              {translate("general.updatedAt")}
                            </span>
                            {item.updatedAt ? (
                              <RelativeTime value={item.updatedAt} />
                            ) : (
                              <ListDate value={item.updatedAt} />
                            )}
                          </td>

                          <td role="cell" className={styles.actionsCell}>
                            <RowActionButtons
                              label={translate("content.rowActions", {
                                title: item.title,
                              })}
                              actions={rowActions(item)}
                            />
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <DataListEmptyRow colSpan={6}>
                      {emptyListLabel}
                    </DataListEmptyRow>
                  )}
                </tbody>
              </table>
            </DataListSurface>
          </div>
        )
      )}

      {pagination && (
        <DataListPagination heading={heading} pagination={pagination} />
      )}

      <ConfirmDialog
        open={confirm.open}
        error={confirm.error}
        title={translate("content.deleteTitle")}
        confirmLabel={translate("general.actions.delete")}
        confirmColor="error"
        loading={confirm.pending}
        onCancelAction={confirm.hide}
        onConfirmAction={confirmDelete}
      >
        {confirm.payload ? (
          <p>
            {translate("content.deleteNamed", { title: confirm.payload.title })}
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={bulkConfirm.open}
        error={bulkConfirm.error}
        title={translate("content.bulkDeleteTitle")}
        confirmLabel={translate("general.actions.delete")}
        confirmColor="error"
        loading={bulkConfirm.pending}
        onCancelAction={bulkConfirm.hide}
        onConfirmAction={confirmBulkDelete}
      >
        {bulkConfirm.payload ? (
          <p>
            {translate("content.bulkDeleteNamed", {
              count: number(bulkConfirm.payload.ids.length),
            })}
          </p>
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={bulkStatusConfirm.open}
        error={bulkStatusConfirm.error}
        title={
          bulkStatusConfirm.payload?.action === "draft"
            ? translate("content.bulkDraftTitle")
            : translate("content.bulkPublishTitle")
        }
        confirmLabel={
          bulkStatusConfirm.payload?.action === "draft"
            ? translate("content.bulkDraft")
            : translate("content.bulkPublish")
        }
        loading={bulkStatusConfirm.pending}
        onCancelAction={bulkStatusConfirm.hide}
        onConfirmAction={confirmBulkStatus}
      >
        {bulkStatusConfirm.payload ? (
          <p>
            {translate(
              bulkStatusConfirm.payload.action === "draft"
                ? "content.bulkDraftNamed"
                : "content.bulkPublishNamed",
              { count: number(bulkStatusConfirm.payload.ids.length) },
            )}
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={bulkTagConfirm.open}
        error={bulkTagConfirm.error}
        title={translate("content.bulkAddTagTitle")}
        confirmLabel={translate("content.bulkAddTag")}
        loading={bulkTagConfirm.pending}
        onCancelAction={bulkTagConfirm.hide}
        onConfirmAction={confirmBulkTag}
      >
        <Select
          label={translate("content.bulkTagLabel")}
          placeholder={translate("content.bulkTagPlaceholder")}
          value={bulkTagId}
          options={taxonomyOptions.TAG.map(({ id, name }) => ({
            value: id,
            label: name,
          }))}
          onChangeAction={setBulkTagId}
          fullWidth
        />
        {bulkTagConfirm.payload ? (
          <p>
            {translate("content.bulkTagNamed", {
              count: number(bulkTagConfirm.payload.ids.length),
            })}
          </p>
        ) : null}
      </ConfirmDialog>
    </AdminPageLayout>
  );
}
