"use client";

import { AppearanceSchema } from "@nextpress/shared";
import {
  maxMenuDepth,
  maxMenuItems,
  NavigationLocationSchema,
  NavigationMenuListSchema,
} from "@nextpress/shared/api-contracts";
import { isPagePath, pageLayouts } from "@nextpress/shared/content";
import { pluralCategory } from "@nextpress/shared/i18n";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FaBeer,
  FaEye,
  FaEyeSlash,
  FaIndent,
  FaLink,
  FaOutdent,
  FaPlus,
  FaSearch,
} from "react-icons/fa";
import { FaFloppyDisk, FaXmark } from "react-icons/fa6";
import { z } from "zod";

import { StatusPill } from "@/features/content/publication/StatusPill";
import { isSystemPage } from "@/features/pages/system-page";
import { apiFetch, jsonFetcher } from "@/lib/api";
import { ApiRequestError } from "@/lib/api/client";
import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { EmptyState } from "@/ui/components/EmptyState";
import { SelectionOption } from "@/ui/components/SelectionOption";
import {
  SortableDragPreview,
  SortableDropPlaceholder,
  SortableRemoveButton,
  SortableRow,
  sortableHandleId,
  useSortableReorder,
} from "@/ui/components/Sortable";
import sortableStyles from "@/ui/components/Sortable/Sortable.module.css";
import { TabPanel, TabStrip } from "@/ui/components/TabStrip";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import {
  AdminAsyncButton,
  AdminButton,
  ConfirmDialog,
  Input,
  Section,
  Select,
  Toggle,
  Tooltip,
} from "@/ui/primitives";
import { AdminIconButton } from "@/ui/primitives/Buttons";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";
import { showToast } from "@/ui/utils";

import {
  ancestors,
  flattenMenuItems,
  menuDropPlaceholderIndex,
  moveMenuItem,
  menuIndentSize,
  projectMenuItemDrop,
  projectMenuItemMove,
} from "./menu-items";
import styles from "./MenusScreen.module.css";

import type {
  NavigationItemInput,
  NavigationMenuInput,
} from "@nextpress/shared/api-contracts";

import type { AdminMessageKey } from "@/lib/i18n/messages";

type Menu = z.infer<typeof NavigationMenuListSchema>[number];
type Location = z.infer<typeof NavigationLocationSchema>;
type DropTarget = NonNullable<ReturnType<typeof projectMenuItemDrop>>;

const endpoint = "/api/admin/navigation";
const emptyMenu: NavigationMenuInput = { name: "", locations: [], items: [] };
const contentResults = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      slug: z.string(),
      type: z.enum(["PAGE", "POST"]),
      layout: z.string().optional(),
      parentId: z.string().nullable().optional(),
      status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
      publishedAt: z.string().nullable().optional(),
    }),
  ),
});
const taxonomyResults = z.object({
  items: z.array(z.object({ id: z.string(), name: z.string() })),
});

async function readMenus() {
  const result = await jsonFetcher<unknown>(endpoint, { cache: "no-store" });

  return NavigationMenuListSchema.parse(result);
}

export function MenusScreen() {
  const locale = useAdminLocale();
  const translate = useTranslations();

  const [menus, setMenus] = useState<Menu[]>([]);
  const [search, setSearch] = useState("");
  const [groups, setGroups] = useState<
    {
      title: string;
      kind: "content" | "taxonomy";
      entries: {
        id: string;
        title: string;
        href?: string;
        status?: "DRAFT" | "PUBLISHED";
        publishedAt?: string | null;
        systemPage?: boolean;
      }[];
    }[]
  >([]);
  const [checked, setChecked] = useState<string[]>([]);
  const [taxonomies, setTaxonomies] = useState<{ id: string; title: string }[]>(
    [],
  );
  const focusTarget = useRef<string | null>(null);
  const [selected, setSelected] = useState("");
  const [activeLocation, setActiveLocation] = useState<Location>("header");
  const [requestedLocation, setRequestedLocation] = useState<Location | null>(
    null,
  );
  const [sidebarSupported, setSidebarSupported] = useState(false);
  const [draft, setDraft] = useState(emptyMenu);
  const [destinations, setDestinations] = useState<
    {
      id: string;
      title: string;
      href: string;
      status?: "DRAFT" | "PUBLISHED";
      publishedAt?: string | null;
      systemPage?: boolean;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<"save" | null>(null);
  const busy = pending !== null;
  const [message, setMessage] = useState("");
  const [error, setError] = useState<AdminMessageKey | "">("");
  const [destinationError, setDestinationError] = useState(false);
  const saved = menus.find(({ id }) => selected === id);
  const baseline = saved
    ? { name: saved.name, locations: saved.locations, items: saved.items }
    : emptyMenu;
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);

  useEffect(() => {
    const controller = new AbortController();

    apiFetch("/api/admin/settings/appearance", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Unable to load navigation capabilities");
        }

        const appearance = AppearanceSchema.parse(await response.json());

        if (!controller.signal.aborted) {
          setSidebarSupported(
            appearance.templateSettings[appearance.websiteTemplate].showSidebar,
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSidebarSupported(false);
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;

    void readMenus()
      .then((data) => {
        if (active) {
          setMenus(data);
          const assigned = data.find((menu) =>
            menu.locations.includes("header"),
          );

          if (assigned) {
            setSelected(assigned.id);
            setDraft({
              name: assigned.name,
              locations: assigned.locations,
              items: assigned.items,
            });
          }
        }
      })
      .catch(() => {
        if (active) {
          setError("menus.loadError");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDestinations() {
      const query = new URLSearchParams({ limit: "100" });

      if (search.trim()) {
        query.set("q", search.trim());
      }

      try {
        const paths = [
          `pages?${query}`,
          `post?${query}`,
          `admin/tags?${query}&type=CATEGORY`,
          `admin/tags?${query}&type=TAG`,
        ];
        const [pages, posts, categories, tags] = await Promise.all(
          paths.map(async (path) => {
            const response = await apiFetch(`/api/${path}`, {
              signal: controller.signal,
            });

            if (!response.ok) {
              throw new Error("Unable to load menu destinations");
            }

            return response.json();
          }),
        );

        if (!controller.signal.aborted) {
          const pageEntries = contentResults.parse(pages).items;
          const postEntries = contentResults.parse(posts).items;
          const pagePaths = new Map<string, string>();
          const pageById = new Map(pageEntries.map((page) => [page.id, page]));

          function resolvePagePath(id: string, depth = 0): string | null {
            if (pagePaths.has(id)) {
              return pagePaths.get(id) ?? null;
            }

            const page = pageById.get(id);

            if (!page || depth >= 8) {
              return null;
            }

            if (page.layout === pageLayouts.home && !page.parentId) {
              pagePaths.set(id, "/");

              return "/";
            }

            if (page.layout === pageLayouts.posts) {
              pagePaths.set(id, "/posts");

              return "/posts";
            }

            const parentPath = page.parentId
              ? resolvePagePath(page.parentId, depth + 1)
              : "";
            const segments = [
              ...(parentPath && parentPath !== "/"
                ? parentPath.split("/").filter(Boolean)
                : []),
              page.slug,
            ];
            const path = isPagePath(segments) ? `/${segments.join("/")}` : null;

            if (path) {
              pagePaths.set(id, path);
            }

            return path;
          }

          const pageDestinations = pageEntries.map((page) => ({
            id: page.id,
            title: page.title,
            href: resolvePagePath(page.id) ?? `/pages/${page.slug}`,
            status: page.status,
            publishedAt: page.publishedAt,
            systemPage: isSystemPage(page.layout, page.slug),
          }));
          const postDestinations = postEntries.map((post) => ({
            id: post.id,
            title: post.title,
            href: `/posts/${post.slug}`,
            status: post.status,
            publishedAt: post.publishedAt,
          }));
          const categoryEntries = taxonomyResults
            .parse(categories)
            .items.map(({ id, name }) => ({ id, title: name }));
          const tagEntries = taxonomyResults
            .parse(tags)
            .items.map(({ id, name }) => ({ id, title: name }));

          setGroups([
            {
              title: translate("general.navigation.pages"),
              kind: "content",
              entries: pageDestinations,
            },
            {
              title: translate("general.navigation.posts"),
              kind: "content",
              entries: postDestinations,
            },
            {
              title: translate("menus.categories"),
              kind: "taxonomy",
              entries: categoryEntries,
            },
            {
              title: translate("menus.tags"),
              kind: "taxonomy",
              entries: tagEntries,
            },
          ]);
          setDestinations([...pageDestinations, ...postDestinations]);
          setTaxonomies([...categoryEntries, ...tagEntries]);
          setDestinationError(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setDestinationError(true);
        }
      }
    }

    const timer = window.setTimeout(() => void loadDestinations(), 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [translate, search]);

  const sortable = useSortableReorder<DropTarget>({
    disabled: busy,
    order: flattenMenuItems(draft.items).map(({ item }) => item.id),
    restingTarget: (id) => {
      const item = draft.items.find((entry) => entry.id === id);

      if (!item) {
        return null;
      }

      const siblings = draft.items.filter(
        (entry) => entry.parentId === item.parentId,
      );
      const siblingIndex = siblings.findIndex((entry) => entry.id === id);

      return projectMenuItemMove(
        draft.items,
        id,
        item.parentId,
        siblings[siblingIndex + 1]?.id,
      );
    },
    projectTarget: ({ id, clientX, startX, depth, slotIndex, hovered }) => {
      const requestedDepth = Math.max(
        0,
        depth + Math.round((clientX - startX) / menuIndentSize),
      );
      const insideTargetId =
        hovered && requestedDepth > hovered.depth ? hovered.id : undefined;

      return projectMenuItemDrop(
        draft.items,
        id,
        slotIndex,
        requestedDepth,
        insideTargetId,
      );
    },
    isSameTarget: (current, next) =>
      current.parentId === next.parentId &&
      current.beforeId === next.beforeId &&
      current.depth === next.depth,
    placeholderIndex: (target) => menuDropPlaceholderIndex(draft.items, target),
    commit: placeItem,
    onStart: () => setMessage(translate("menus.movingMenuItem")),
    onKeyboardMove: (id, direction) => {
      const item = draft.items.find((entry) => entry.id === id);

      if (item) {
        move(item, direction);
      }
    },
  });

  useLayoutEffect(() => {
    if (focusTarget.current) {
      document.getElementById(focusTarget.current)?.focus();
      focusTarget.current = null;
    }
  }, [draft.items]);

  function selectMenu(id: string, available = menus) {
    const menu = available.find((entry) => entry.id === id);
    setSelected(menu?.id ?? "");
    setDraft(
      menu
        ? { name: menu.name, locations: menu.locations, items: menu.items }
        : emptyMenu,
    );
  }

  function selectLocation(location: Location) {
    if (location === activeLocation) {
      return;
    }

    if (dirty) {
      setRequestedLocation(location);

      return;
    }

    activateLocation(location);
  }

  function activateLocation(location: Location) {
    setActiveLocation(location);
    const assigned = menus.find((menu) => menu.locations.includes(location));
    selectMenu(assigned?.id ?? "");
  }

  function addItems(
    kind: NavigationItemInput["kind"],
    entries: Pick<NavigationItemInput, "label" | "value">[],
  ) {
    const added = entries
      .slice(0, maxMenuItems - draft.items.length)
      .map(({ label, value }) => ({
        id: crypto.randomUUID(),
        parentId: null,
        kind,
        label: kind === "content" ? "" : label,
        value,
        newTab: false,
        visible: true,
      }));

    setDraft({ ...draft, items: [...draft.items, ...added] });
    setChecked((current) =>
      current.filter((id) => !added.some(({ value }) => value === id)),
    );
  }

  function patchItem(id: string, patch: Partial<NavigationItemInput>) {
    setDraft({
      ...draft,
      items: draft.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    });
  }

  function move(item: NavigationItemInput, direction: number) {
    const siblings = draft.items.filter(
      ({ parentId }) => parentId === item.parentId,
    );
    const destination =
      siblings.findIndex(({ id }) => id === item.id) + direction;
    const other = siblings[destination];

    if (!other) {
      return;
    }

    const items = draft.items.map((entry) => {
      if (entry.id === item.id) {
        return other;
      }

      return entry.id === other.id ? item : entry;
    });

    focusTarget.current = sortableHandleId(item.id);
    setDraft({ ...draft, items });
    setMessage(
      translate(direction < 0 ? "menus.movedUp" : "menus.movedDown", {
        name: item.label || translate("menus.menuItem"),
      }),
    );
  }

  function removeItem(item: NavigationItemInput) {
    focusTarget.current = "menu-add-item";
    const removed = new Set([
      item.id,
      ...draft.items
        .filter((entry) => ancestors(entry, draft.items).includes(item.id))
        .map(({ id }) => id),
    ]);

    setDraft({
      ...draft,
      items: draft.items.filter(({ id }) => !removed.has(id)),
    });
    setMessage(translate("menus.itemRemoved"));
  }

  function applyMenuItems(items: NavigationItemInput[] | null) {
    if (!items) {
      setError("menus.invalidMove");

      return;
    }

    setError("");
    setDraft({ ...draft, items });
  }

  function placeItem(id: string, target: DropTarget) {
    const current = draft.items.find((item) => item.id === id);
    const siblings = draft.items.filter(
      (item) => item.parentId === current?.parentId,
    );
    const currentIndex = siblings.findIndex((item) => item.id === id);

    if (
      current?.parentId === target.parentId &&
      siblings[currentIndex + 1]?.id === target.beforeId
    ) {
      return;
    }

    const items = moveMenuItem(
      draft.items,
      id,
      target.parentId,
      target.beforeId,
    );

    if (!items) {
      setError("menus.invalidMove");

      return;
    }

    const moved = items.find((item) => item.id === id);
    setError("");
    setDraft({ ...draft, items });
    setMessage(
      translate("menus.itemMoved", {
        label: moved?.label || translate("menus.menuItem"),
      }),
    );
  }

  async function persist() {
    setPending("save");
    setError("");
    setMessage("");

    try {
      const body = saved
        ? {
            action: "update",
            id: saved.id,
            version: saved.version,
            menu: draft,
          }
        : { action: "create", menu: draft };

      const result = await jsonFetcher<unknown>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const { id } = z.object({ id: z.string() }).parse(result);
      const available = await readMenus();

      setMenus(available);
      selectMenu(id, available);
      showToast(translate("menus.saved"));
    } catch (failure) {
      showToast(
        translate(
          failure instanceof ApiRequestError && failure.status === 409
            ? "menus.conflict"
            : apiErrorMessageKey(failure, "menus.operationFailed"),
        ),
        "error",
      );
    } finally {
      setPending(null);
    }
  }

  function renderItems() {
    const orderedItems = flattenMenuItems(draft.items);

    if (!orderedItems.length) {
      return null;
    }

    const { placeholderIndex, drag, target } = sortable;
    const dropPlaceholder =
      drag && target ? (
        <SortableDropPlaceholder
          key="menu-drop-placeholder"
          height={drag.height}
          depth={target.depth}
          indent={menuIndentSize}
        />
      ) : null;

    return (
      <ul className="space-y-3" data-sortable-list>
        {orderedItems.map(({ item, depth }, rowIndex) => {
          const siblings = draft.items.filter(
            (entry) => entry.parentId === item.parentId,
          );
          const index = siblings.findIndex((entry) => entry.id === item.id);
          const parents = draft.items.filter(
            (candidate) =>
              candidate.id !== item.id &&
              !ancestors(candidate, draft.items).includes(item.id),
          );
          const choices = item.kind === "taxonomy" ? taxonomies : destinations;
          const descendants = draft.items.filter((entry) =>
            ancestors(entry, draft.items).includes(item.id),
          );
          const subtreeDepth = Math.max(
            1,
            ...descendants.map((entry) => {
              const path = ancestors(entry, draft.items);

              return path.indexOf(item.id) + 2;
            }),
          );
          const defaultLabel =
            item.kind === "content"
              ? destinations.find(({ id }) => id === item.value)?.title
              : undefined;
          const hasDestination =
            item.kind === "content" || item.kind === "taxonomy"
              ? choices.some(({ id }) => id === item.value)
              : true;
          const destination =
            item.kind === "content"
              ? destinations.find(({ id }) => id === item.value)
              : undefined;
          const title =
            item.label ||
            (item.kind === "content" || item.kind === "taxonomy"
              ? (item.kind === "taxonomy" ? taxonomies : destinations).find(
                  ({ id }) => id === item.value,
                )?.title
              : "") ||
            item.value ||
            translate("menus.untitledItem");
          const titleStatus =
            destination?.status === "PUBLISHED"
              ? "published"
              : destination?.status === "DRAFT"
                ? "draft"
                : "default";

          return (
            <Fragment key={item.id}>
              {placeholderIndex === rowIndex && dropPlaceholder}
              <SortableRow
                id={item.id}
                depth={depth}
                status={titleStatus}
                dragging={drag?.id === item.id}
                className={`${styles.menuItemRow} ${!item.visible ? styles.hiddenMenuItem : ""}`}
                disclosureClassName={styles.accordion}
                headerClassName={styles.accordionHeader}
                style={{
                  marginInlineStart: `max(0px, ${depth} * var(--menu-indent, ${menuIndentSize}px))`,
                }}
                handleProps={sortable.getHandleProps(item.id)}
                handleLabel={translate("menus.dragMenuItemToReorder")}
                handleDescribedBy="menu-drag-instructions"
                remove={
                  <SortableRemoveButton
                    label={translate("menus.removeItem")}
                    onRemove={() => removeItem(item)}
                  />
                }
                expansion={
                  <>
                    {item.kind === "content" && !hasDestination && (
                      <p className="px-3 pt-2 text-sm text-(--text-warning)">
                        {translate("menus.destinationUnavailable")}
                      </p>
                    )}
                    {destination?.status === "PUBLISHED" &&
                      (!destination.publishedAt ||
                        Date.parse(destination.publishedAt) > Date.now()) && (
                        <p className="px-3 pt-2 text-sm text-(--text-warning)">
                          {translate("menus.destinationUnpublished")}
                        </p>
                      )}
                    {!item.visible && (
                      <p className="px-3 pt-2 text-sm text-(--text-muted)">
                        {translate("menus.manuallyHidden")}
                      </p>
                    )}
                    <div className={styles.accordionContent}>
                      {(destination?.systemPage || destination?.status) && (
                        <div className="mb-3 flex flex-wrap gap-2">
                          {destination.systemPage && (
                            <span className="admin-badge admin-badge-info">
                              {translate("menus.systemPage")}
                            </span>
                          )}
                          {destination.status && (
                            <StatusPill
                              status={
                                destination.status === "DRAFT"
                                  ? "DRAFT"
                                  : !destination.publishedAt
                                    ? "MISSING_DATE"
                                    : Date.parse(destination.publishedAt) >
                                        Date.now()
                                      ? "SCHEDULED"
                                      : "PUBLISHED"
                              }
                            />
                          )}
                        </div>
                      )}
                      <div className="grid w-full min-w-0 grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2">
                        <Input
                          label={translate("menus.label")}
                          aria-label={translate("menus.itemLabel")}
                          placeholder={translate("menus.itemLabel")}
                          value={item.label || defaultLabel || ""}
                          fullWidth
                          onChange={(event) =>
                            patchItem(item.id, { label: event.target.value })
                          }
                        />
                        {(item.kind === "content" ||
                          item.kind === "taxonomy") && (
                          <Select
                            label={
                              item.kind === "content"
                                ? translate("menus.page")
                                : translate(`menus.kind.${item.kind}`)
                            }
                            fullWidth
                            placeholder={translate("menus.selectContent")}
                            value={item.value}
                            options={[
                              ...(!choices.some(
                                ({ id }) => id === item.value,
                              ) && item.value
                                ? [
                                    {
                                      value: item.value,
                                      label: translate(
                                        "menus.existingReference",
                                      ),
                                    },
                                  ]
                                : []),
                              ...choices.map(({ id, title }) => ({
                                value: id,
                                label: title,
                              })),
                            ]}
                            onChangeAction={(value) => {
                              patchItem(item.id, { value });
                            }}
                          />
                        )}
                        {item.kind === "content" && (
                          <div className="flex min-w-0 items-baseline gap-2 text-sm sm:col-span-2">
                            <span className="shrink-0 font-medium text-(--text-secondary)">
                              {translate("menus.resolvedUrl")}
                            </span>
                            <span className="min-w-0 break-all text-(--text-muted)">
                              {destinations.find(({ id }) => id === item.value)
                                ?.href ?? item.value}
                            </span>
                          </div>
                        )}
                        {(item.kind === "internal" ||
                          item.kind === "external") && (
                          <Input
                            label={translate("menus.url")}
                            aria-label={translate("menus.linkUrl")}
                            value={item.value}
                            fullWidth
                            className="sm:col-start-2"
                            onChange={(event) => {
                              const value = event.target.value;

                              patchItem(item.id, {
                                value,
                                kind: value.startsWith("/")
                                  ? "internal"
                                  : "external",
                              });
                            }}
                          />
                        )}
                        <div
                          className={`sm:col-span-2 ${
                            item.kind === "group"
                              ? "grid min-w-0 grid-cols-1 gap-3"
                              : `grid min-w-0 grid-cols-1 gap-3 ${styles.parentOptionsWithToggle}`
                          }`}
                        >
                          <Select
                            label={translate("menus.parentItem")}
                            id={`menu-parent-${item.id}`}
                            fullWidth
                            value={item.parentId ?? ""}
                            options={[
                              {
                                value: "",
                                label: translate("menus.topLevel"),
                              },
                              ...parents
                                .filter(
                                  (parent) =>
                                    ancestors(parent, draft.items).length +
                                      subtreeDepth <
                                    maxMenuDepth,
                                )
                                .map((parent) => ({
                                  value: parent.id,
                                  label:
                                    parent.label ||
                                    parent.value ||
                                    translate("menus.untitledItem"),
                                })),
                            ]}
                            onChangeAction={(value) => {
                              focusTarget.current = `menu-parent-${item.id}`;
                              patchItem(item.id, { parentId: value || null });
                              setMessage(translate("menus.itemLevelChanged"));
                            }}
                          />
                          {item.kind !== "group" && (
                            <Toggle
                              checked={item.newTab}
                              color="primary"
                              onChangeAction={(newTab) =>
                                patchItem(item.id, { newTab })
                              }
                              size="sm"
                              inlineLabel={translate("menus.openInNewTab")}
                            />
                          )}
                        </div>
                      </div>
                      {(index > 0 || item.parentId) && (
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-(--surface-border) pt-3">
                          {index > 0 && (
                            <AdminIconButton
                              type="button"
                              icon={FaIndent}
                              iconSize={14}
                              variant="ghost"
                              size="md"
                              aria-label={translate("menus.indent")}
                              title={translate("menus.indent")}
                              onClick={() =>
                                applyMenuItems(
                                  moveMenuItem(
                                    draft.items,
                                    item.id,
                                    siblings[index - 1].id,
                                  ),
                                )
                              }
                            />
                          )}
                          {item.parentId && (
                            <AdminIconButton
                              type="button"
                              icon={FaOutdent}
                              iconSize={14}
                              variant="ghost"
                              size="md"
                              aria-label={translate("menus.outdent")}
                              title={translate("menus.outdent")}
                              onClick={() =>
                                applyMenuItems(
                                  moveMenuItem(
                                    draft.items,
                                    item.id,
                                    ancestors(item, draft.items)[1] ?? null,
                                  ),
                                )
                              }
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </>
                }
              >
                <span
                  className={`${sortableStyles.title} ${styles.menuItemName} min-w-0 text-base leading-6 font-semibold text-(--text-primary)`}
                  role="heading"
                  aria-level={3}
                >
                  <TruncatedText value={title} />
                </span>
                <span
                  className={`${styles.menuItemKind} shrink-0 text-sm text-(--text-muted)`}
                >
                  {item.kind === "internal" || item.kind === "external"
                    ? translate("menus.customLink")
                    : translate(`menus.kind.${item.kind}`)}
                </span>
                <Tooltip
                  id={`menu-visibility-${item.id}`}
                  content={
                    item.visible
                      ? translate("menus.hideMenuItem")
                      : translate("menus.showMenuItem")
                  }
                >
                  <button
                    type="button"
                    aria-label={
                      item.visible
                        ? translate("menus.hideItemFromPublicMenu")
                        : translate("menus.showItemInPublicMenu")
                    }
                    title={
                      item.visible
                        ? translate("menus.hideItemFromPublicMenu")
                        : translate("menus.showItemInPublicMenu")
                    }
                    className="menu-visibility inline-flex size-9 shrink-0 items-center justify-center rounded-(--radius-control) border-0 bg-transparent text-(--text-muted) focus-visible:outline-2 focus-visible:outline-(--focus-color)"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.preventDefault();
                      patchItem(item.id, { visible: !item.visible });
                    }}
                  >
                    {item.visible ? (
                      <FaEye aria-hidden="true" />
                    ) : (
                      <FaEyeSlash aria-hidden="true" />
                    )}
                  </button>
                </Tooltip>
              </SortableRow>
            </Fragment>
          );
        })}
        {placeholderIndex === orderedItems.length && dropPlaceholder}
      </ul>
    );
  }

  if (loading) {
    return <p role="status">{translate("menus.loading")}</p>;
  }

  const locations = NavigationLocationSchema.options.filter(
    (location) => location !== "sidebar" || sidebarSupported,
  );

  return (
    <AdminPageLayout
      title={translate("general.navigation.menus")}
      description={translate("menus.manageYourWebsiteNavigation")}
      status={
        dirty ? (
          <span role="status">{translate("menus.unsavedChanges")}</span>
        ) : null
      }
      actions={
        <>
          <AdminButton
            variant="ghost"
            disabled={busy || !dirty}
            onClick={() => selectMenu(selected)}
          >
            <FaXmark aria-hidden="true" />
            {translate("general.actions.cancel")}
          </AdminButton>
          <AdminAsyncButton
            color="primary"
            icon={FaFloppyDisk}
            disabled={busy || !dirty}
            loading={pending === "save"}
            onClick={() => void persist()}
          >
            {translate("general.actions.save")}
          </AdminAsyncButton>
        </>
      }
    >
      {error && <p role="alert">{translate(error)}</p>}
      {destinationError && (
        <p role="alert">{translate("menus.destinationsError")}</p>
      )}
      {message && (
        <span className="sr-only" role="status">
          {message}
        </span>
      )}
      <fieldset disabled={busy} className="admin-tab-stack">
        <TabStrip
          label={translate("menus.menuLocations")}
          active={activeLocation}
          tabs={locations.map((id) => ({
            id,
            panelId: `menu-location-${id}`,
            label: translate(`menus.location.${id}`),
          }))}
          onSelect={selectLocation}
        />
        {locations
          .filter((id) => id !== activeLocation)
          .map((id) => (
            <TabPanel key={id} id={`menu-location-${id}`} active={false} />
          ))}
        <TabPanel id={`menu-location-${activeLocation}`} active>
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Section title={translate("menus.addMenuItems")}>
              <div className="grid gap-3">
                <Input
                  aria-label={translate("menus.searchPages")}
                  placeholder={translate("menus.searchPages")}
                  type="search"
                  size="sm"
                  value={search}
                  fullWidth
                  leftIcon={<FaSearch size={14} />}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setChecked([]);
                  }}
                />
                {groups.slice(0, 1).map(({ kind, entries }) => (
                  <div key={kind}>
                    <div className="grid max-h-48 min-w-0 gap-1 overflow-auto rounded-(--radius-control) border border-(--surface-border) p-2">
                      {entries.map(({ id, title, status, systemPage }) => (
                        <SelectionOption
                          key={id}
                          id={id}
                          title={title}
                          checked={checked.includes(id)}
                          status={status}
                          systemPage={systemPage}
                          onCheckedChange={(isChecked) =>
                            setChecked(
                              isChecked
                                ? [...checked, id]
                                : checked.filter((entry) => entry !== id),
                            )
                          }
                        />
                      ))}
                    </div>
                    <AdminButton
                      type="button"
                      variant="solid"
                      color="primary"
                      size="md"
                      fullWidth
                      className="mt-3"
                      disabled={
                        !entries.some(({ id }) => checked.includes(id)) ||
                        draft.items.length >= maxMenuItems
                      }
                      onClick={() =>
                        addItems(
                          kind,
                          entries
                            .filter(({ id }) => checked.includes(id))
                            .map(({ id, title }) => ({
                              label: title,
                              value: id,
                            })),
                        )
                      }
                    >
                      <FaPlus aria-hidden="true" />
                      {translate("menus.addSelected")}
                    </AdminButton>
                  </div>
                ))}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <AdminButton
                    id="menu-add-item"
                    type="button"
                    variant="outline"
                    color="primary"
                    size="md"
                    fullWidth
                    disabled={draft.items.length >= maxMenuItems}
                    onClick={() =>
                      addItems("external", [{ label: "", value: "" }])
                    }
                  >
                    <FaLink aria-hidden="true" />
                    {translate("menus.customLink")}
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="outline"
                    color="primary"
                    size="md"
                    fullWidth
                    disabled={draft.items.length >= maxMenuItems}
                    onClick={() =>
                      addItems("group", [
                        { label: translate("menus.kind.group"), value: "" },
                      ])
                    }
                  >
                    <FaPlus aria-hidden="true" />
                    {translate("menus.kind.group")}
                  </AdminButton>
                </div>
              </div>
            </Section>
            <Section title={translate("menus.menuStructure")}>
              {draft.items.length > 0 ? (
                <>
                  <p className="mb-3 text-sm text-(--text-muted)">
                    {translate(
                      pluralCategory(locale, draft.items.length) === "one"
                        ? "menus.itemCountOne"
                        : "menus.itemCountOther",
                      { count: draft.items.length },
                    )}
                  </p>
                  <span id="menu-drag-instructions" className="sr-only">
                    {translate("menus.dragInstructions")}
                  </span>
                  {renderItems()}
                </>
              ) : (
                <EmptyState
                  icon={FaBeer}
                  heading={translate("menus.noMenuItemsYet")}
                  description={translate("menus.emptyHint")}
                />
              )}
            </Section>
          </div>
        </TabPanel>
      </fieldset>
      <ConfirmDialog
        open={requestedLocation !== null}
        title={translate("menus.discardChanges")}
        onCancelAction={() => setRequestedLocation(null)}
        onConfirmAction={() => {
          if (requestedLocation) {
            activateLocation(requestedLocation);
            setRequestedLocation(null);
          }
        }}
      />
      {sortable.drag && (
        <SortableDragPreview
          drag={sortable.drag}
          label={
            draft.items.find(({ id }) => id === sortable.drag?.id)?.label ||
            translate("menus.menuItem")
          }
        />
      )}
    </AdminPageLayout>
  );
}
