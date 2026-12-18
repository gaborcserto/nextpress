import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { Section } from "@/ui/primitives";

import { DashboardActionLink } from "./DashboardActionLink";
import styles from "./DashboardScreen.module.css";

import type { DashboardSummary } from "@nextpress/shared/api-contracts";

export function ContentHealthCard({
  health,
}: {
  health: DashboardSummary["contentHealth"];
}) {
  const text = useTranslations("dashboard");
  const { number } = useFormatter();
  const issues = [
    {
      key: "images",
      label: text("imagesWithoutAlt"),
      count: health.imagesWithoutAlt,
      href: "/admin/media",
    },
    {
      key: "posts",
      label: text("postsWithoutCover"),
      count: health.postsWithoutCover,
      href: "/admin/posts",
    },
  ].filter(({ count }) => count > 0);

  return (
    <Section title={text("contentHealth")} className={styles.healthCard}>
      <p className={styles.healthDescription}>{text("contentHealthHint")}</p>
      {issues.length === 0 ? (
        <p className={styles.empty}>{text("noIssues")}</p>
      ) : (
        <ul>
          {issues.map(({ key, label, count, href }) => (
            <li key={key} className={styles.row}>
              <span aria-hidden="true" className={styles.attentionDot} />
              <span className={styles.healthLabel}>
                {label} <span className={styles.count}>{number(count)}</span>
              </span>
              <DashboardActionLink href={href} label={text("review")} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
