import { type MediaDetails as Asset } from "@nextpress/shared/media";

import { useTranslations } from "@/lib/i18n/use-translations";

import styles from "./MediaDetails.module.css";

/** Where the file is used, when the server reports it; a retained or incomplete list is said so. */
export function MetadataUsage({ asset }: { asset: Asset }) {
  const text = useTranslations("media");

  if (asset.inUse !== true) {
    return null;
  }

  return (
    <section aria-labelledby="media-usage-heading" className="grid gap-2">
      <h3 id="media-usage-heading" className="font-semibold">
        {text("referencedContent")}
      </h3>
      {asset.references?.length ? (
        <ul className="grid gap-1 text-sm">
          {asset.references.map((reference) => (
            <li key={reference.id}>
              <a
                className={styles.link}
                href={`/admin/${reference.type === "POST" ? "posts" : "pages"}/${reference.id}`}
              >
                {reference.title}
              </a>
              <span className="text-(--text-muted)">
                {" "}
                ·{" "}
                {text(
                  reference.status === "PUBLISHED" ? "published" : "draft",
                )}{" "}
                ·{" "}
                {reference.uses
                  .map((use) => text(`referenceUse.${use}`))
                  .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">{text("retainedReferenceNotice")}</p>
      )}
      {asset.referencesMayBeIncomplete && (
        <p className="text-sm text-(--text-muted)">
          {text("referencesMayBeIncomplete")}
        </p>
      )}
    </section>
  );
}
