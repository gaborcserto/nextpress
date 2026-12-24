import Link from "next/link";

import { StatusPill } from "@/features/content/publication/StatusPill";
import { useTranslations } from "@/lib/i18n/use-translations";
import { RelativeTime } from "@/lib/settings/admin-date-time";
import { UserAvatar } from "@/ui/components";
import { Section } from "@/ui/primitives";

import { editorPath, type DashboardContentItem } from "./dashboard-content";
import styles from "./DashboardScreen.module.css";

export function RecentlyUpdatedCard({
  items,
  canEditHomepage,
}: {
  items: DashboardContentItem[];
  canEditHomepage: boolean;
}) {
  const text = useTranslations("dashboard");

  return (
    <Section title={text("recent")}>
      {items.length === 0 ? (
        <>
          <p className={styles.empty}>{text("emptyRecent")}</p>
          {canEditHomepage && (
            <p className={styles.empty}>
              <Link href="/admin/homepage">{text("editHomepage")}</Link>
            </p>
          )}
        </>
      ) : (
        <ul>
          {items.map((item) => {
            const typeLabel =
              item.type === "POST" ? text("post") : text("page");
            const author = item.authorName;

            return (
              <li key={item.id} className={styles.row}>
                <span className={styles.rowType}>{typeLabel}</span>
                <Link href={editorPath(item)} className={styles.rowTitle}>
                  {item.title}
                </Link>
                <StatusPill status={item.publicationState} />
                <span className={styles.rowTime}>
                  <RelativeTime value={item.updatedAt} />
                </span>
                <UserAvatar
                  name={author}
                  image={item.authorImage}
                  size="sm"
                  ariaLabel={author ? undefined : text("noAuthor")}
                  className={author ? "" : styles.avatarEmpty}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
