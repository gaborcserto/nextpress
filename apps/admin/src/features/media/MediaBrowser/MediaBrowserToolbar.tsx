import {
  documentMime,
  MediaBrowseSchema,
  MediaInputMimeSchema,
  type MediaBrowse,
} from "@nextpress/shared/media";
import { useRef, type ReactNode } from "react";
import {
  FaList,
  FaSortAmountDownAlt,
  FaSortAmountUpAlt,
  FaThLarge,
} from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { ToolbarSearch } from "@/ui/components/DataList/ToolbarSearch";
import { AdminIconButton, AdminToggleButton, Select } from "@/ui/primitives";
import segmentedStyles from "@/ui/primitives/SegmentedControl/SegmentedControl.module.css";
import { useSegmentIndicator } from "@/ui/primitives/SegmentedControl/useSegmentIndicator";

import {
  librarySortChoices,
  librarySortKey,
  parseLibrarySortKey,
} from "./media-browser-model";
import styles from "./MediaBrowser.module.css";

type ToolbarProps = {
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  view: "grid" | "list";
  onView?: (view: "grid" | "list") => void;
  libraryPresentation: boolean;
  documents: boolean;
  all: boolean;
  kindControl?: ReactNode;
  formKey: string;
};

/** The filter, sort and view controls above the browser. Submitting the form or changing a select applies the query. */
export function MediaBrowserToolbar(props: ToolbarProps) {
  const {
    query,
    onQuery,
    view,
    onView,
    kindControl,
    formKey,
    libraryPresentation,
    documents,
    all,
  } = props;
  const { formRef, submit, applySelection } = useToolbarSubmit(
    query,
    onQuery,
    libraryPresentation,
  );

  return (
    <form
      ref={formRef}
      key={formKey}
      className={`admin-filter-toolbar ${styles.toolbar}`}
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        submit(event.currentTarget);
      }}
    >
      {kindControl}
      <SearchField query={query} documents={documents} />
      {!documents && (
        <FormatSelect query={query} all={all} onChange={applySelection} />
      )}
      <SortControls
        query={query}
        onQuery={onQuery}
        libraryPresentation={libraryPresentation}
        onChange={applySelection}
      />
      {onView && <ViewToggle view={view} onView={onView} />}
    </form>
  );
}

function SearchField({
  query,
  documents,
}: {
  query: MediaBrowse;
  documents: boolean;
}) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");

  return (
    <ToolbarSearch
      name="q"
      aria-label={documents ? documentText("search") : text("search")}
      defaultValue={query.q}
      maxLength={100}
      placeholder={
        documents
          ? documentText("search")
          : query.folderId
            ? text("searchInFolder")
            : text("search")
      }
      submitLabel={text("searchButton")}
    />
  );
}

/** Applies the filter form when the form is submitted or one of its selects changes. */
function useToolbarSubmit(
  query: MediaBrowse,
  onQuery: (query: MediaBrowse) => void,
  libraryPresentation: boolean,
) {
  const formRef = useRef<HTMLFormElement>(null);

  function submit(form: HTMLFormElement) {
    onQuery(filtersFromForm(new FormData(form), query, libraryPresentation));
  }

  function applySelection() {
    const form = formRef.current;

    if (form) {
      submit(form);
    }
  }

  return { formRef, submit, applySelection };
}

/** The sort and direction the form submits: the library's combined sort choices, or the plain sort field. */
function filtersFromForm(
  values: FormData,
  query: MediaBrowse,
  libraryPresentation: boolean,
) {
  const libraryChoice = libraryPresentation
    ? librarySortChoices[
        parseLibrarySortKey(values.get("sort") as string | null) ??
          librarySortKey(query)
      ]
    : null;

  return MediaBrowseSchema.parse({
    q: values.get("q"),
    sort: libraryChoice?.sort ?? values.get("sort"),
    direction: libraryChoice?.direction ?? query.direction,
    mime: values.get("mime") || undefined,
  });
}

function FormatSelect({
  query,
  all,
  onChange,
}: {
  query: MediaBrowse;
  all: boolean;
  onChange: () => void;
}) {
  const text = useTranslations("media");

  return (
    <Select
      id="media-format"
      name="mime"
      aria-label={text("format")}
      defaultValue={query.mime ?? ""}
      options={[
        { value: "", label: all ? text("allFiles") : text("any") },
        ...MediaInputMimeSchema.options.map((mime) => ({
          value: mime,
          label: mime.slice(6).toUpperCase(),
        })),
        ...(all ? [{ value: documentMime, label: "PDF" }] : []),
      ]}
      onChangeAction={onChange}
    />
  );
}

function SortControls({
  query,
  onQuery,
  libraryPresentation,
  onChange,
}: {
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
  libraryPresentation: boolean;
  onChange: () => void;
}) {
  const text = useTranslations("media");

  return (
    <div className={styles.sortGroup} role="group" aria-label={text("sort")}>
      {libraryPresentation ? (
        <LibrarySortSelect query={query} onChange={onChange} />
      ) : (
        <PlainSortSelect query={query} onChange={onChange} />
      )}
      {!libraryPresentation && (
        <SortDirectionButton query={query} onQuery={onQuery} />
      )}
    </div>
  );
}

function LibrarySortSelect({
  query,
  onChange,
}: {
  query: MediaBrowse;
  onChange: () => void;
}) {
  const text = useTranslations("media");

  return (
    <Select
      id="media-sort"
      name="sort"
      aria-label={text("sort")}
      defaultValue={librarySortKey(query)}
      options={[
        { value: "newest", label: text("sortNewest") },
        { value: "oldest", label: text("sortOldest") },
        { value: "name", label: text("sortName") },
        { value: "largest", label: text("sortLargest") },
        ...(query.sort === "updatedAt"
          ? [{ value: "updated", label: text("updatedAt") }]
          : []),
      ]}
      onChangeAction={onChange}
    />
  );
}

function PlainSortSelect({
  query,
  onChange,
}: {
  query: MediaBrowse;
  onChange: () => void;
}) {
  const text = useTranslations("media");

  return (
    <Select
      id="media-sort"
      name="sort"
      aria-label={text("sort")}
      defaultValue={query.sort}
      options={[
        { value: "createdAt", label: text("createdAt") },
        { value: "updatedAt", label: text("updatedAt") },
        { value: "filename", label: text("filename") },
        { value: "size", label: text("size") },
      ]}
      onChangeAction={onChange}
    />
  );
}

function SortDirectionButton({
  query,
  onQuery,
}: {
  query: MediaBrowse;
  onQuery: (query: MediaBrowse) => void;
}) {
  const text = useTranslations("media");
  const ascending = query.direction === "asc";

  return (
    <AdminIconButton
      icon={ascending ? FaSortAmountUpAlt : FaSortAmountDownAlt}
      iconSize={18}
      variant="ghost"
      className="admin-plain-icon-button"
      aria-label={ascending ? text("newest") : text("oldest")}
      title={ascending ? text("newest") : text("oldest")}
      onClick={() =>
        onQuery({ ...query, direction: ascending ? "desc" : "asc", page: 1 })
      }
    />
  );
}

function ViewToggle({
  view,
  onView,
}: {
  view: "grid" | "list";
  onView: (view: "grid" | "list") => void;
}) {
  const text = useTranslations("media");
  const viewRef = useSegmentIndicator(view, true);

  return (
    <div
      ref={viewRef}
      className={`${styles.viewGroup} ${segmentedStyles.segmented}`}
      role="group"
      aria-label={text("view")}
    >
      <AdminToggleButton
        icon={FaThLarge}
        iconSize={18}
        variant="ghost"
        className="admin-plain-icon-button"
        pressed={view === "grid"}
        aria-label={text("grid")}
        title={text("grid")}
        onClick={() => onView("grid")}
      />
      <AdminToggleButton
        icon={FaList}
        iconSize={18}
        variant="ghost"
        className="admin-plain-icon-button"
        pressed={view === "list"}
        aria-label={text("list")}
        title={text("list")}
        onClick={() => onView("list")}
      />
    </div>
  );
}
