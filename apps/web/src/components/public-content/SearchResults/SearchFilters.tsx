import { LocaleLink as Link } from "@/lib/i18n/client";

import styles from "./SearchResults.module.css";

import type { createTranslations } from "@/lib/i18n/messages";
import type { SearchProps } from "@/templates/types";

type SearchText = ReturnType<typeof createTranslations<"search">>;

// The search form: query, type, taxonomy filters, sort, and the reset link.
export function SearchFilters({
  query,
  data,
  search,
  action,
}: Pick<SearchProps, "query" | "data"> & {
  search: SearchText;
  action: string;
}) {
  return (
    <form
      action={action}
      className={styles.filters}
      role="search"
      aria-label={search("filters")}
    >
      <SearchQueryFields query={query} search={search} />
      {query.type !== "pages" &&
        (["CATEGORY", "TAG"] as const).map((type) => (
          <TaxonomyFilter
            key={type}
            type={type}
            query={query}
            data={data}
            search={search}
          />
        ))}
      <label>
        {search("sort")}
        <select name="sort" defaultValue={query.sort}>
          <option value="relevance">{search("relevance")}</option>
          <option value="newest">{search("newest")}</option>
        </select>
      </label>
      <button type="submit">{search("apply")}</button>
      <Link href="/search">{search("clear")}</Link>
    </form>
  );
}

function TaxonomyFilter({
  type,
  query,
  data,
  search,
}: Pick<SearchProps, "query" | "data"> & {
  type: "CATEGORY" | "TAG";
  search: SearchText;
}) {
  return (
    <label>
      {type === "CATEGORY" ? search("category") : search("tag")}
      <select
        name={type === "CATEGORY" ? "category" : "tag"}
        defaultValue={type === "CATEGORY" ? query.category : query.tag}
      >
        <option value="">{search("all")}</option>
        {data.taxonomies
          .filter((item) => item.type === type)
          .map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.name}
            </option>
          ))}
      </select>
    </label>
  );
}

// The free-text query and the result type.
function SearchQueryFields({
  query,
  search,
}: {
  query: SearchProps["query"];
  search: SearchText;
}) {
  return (
    <>
      <label className={styles.query}>
        {search("label")}
        <input
          name="q"
          type="search"
          defaultValue={query.q}
          placeholder={search("placeholder")}
          maxLength={200}
        />
      </label>
      <label>
        {search("type")}
        <select name="type" defaultValue={query.type}>
          {(["all", "posts", "pages"] as const).map((type) => (
            <option key={type} value={type}>
              {search(type)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
