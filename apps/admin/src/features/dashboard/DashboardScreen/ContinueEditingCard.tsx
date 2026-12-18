import Link from "next/link";
import { FaArrowRight } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  formatRelativeTime,
  useAdminDateLocale,
} from "@/lib/settings/admin-date-time";
import { Section } from "@/ui/primitives";

import { editorPath, type DashboardContentItem } from "./dashboard-content";
import { DashboardActionLink } from "./DashboardActionLink";
import styles from "./DashboardScreen.module.css";

export function ContinueEditingCard({
  drafts,
  draftCount,
}: {
  drafts: DashboardContentItem[];
  draftCount: number;
}) {
  const text = useTranslations("dashboard");
  const locale = useAdminDateLocale();

  return (
    <Section title={text("continueEditing")}>
      {drafts.length === 0 ? (
        <p className={styles.empty}>{text("noDraftsWaiting")}</p>
      ) : (
        <ul className={styles.stack}>
          {drafts.map((item) => {
            const typeLabel =
              item.type === "POST" ? text("post") : text("page");

            return (
              <li key={item.id}>
                <Link href={editorPath(item)} className={styles.draftItem}>
                  <span className={styles.itemTitle}>{item.title}</span>
                  <span className={styles.itemMeta}>
                    {text("draftOf", { type: typeLabel })}
                    {" · "}
                    {text("editedTime", {
                      time: formatRelativeTime(item.updatedAt, locale),
                    })}
                  </span>
                  <FaArrowRight
                    className={styles.draftArrow}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {draftCount > 0 && (
        <DashboardActionLink
          href="/admin/posts?status=DRAFT"
          label={
            draftCount === 1
              ? text("allDraftsOne")
              : text("allDrafts", { count: draftCount })
          }
          footer
        />
      )}
    </Section>
  );
}
