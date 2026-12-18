import Link from "next/link";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { Section } from "@/ui/primitives";

import styles from "./DashboardScreen.module.css";

import type { DashboardSummary } from "@nextpress/shared/api-contracts";

export function ContentSummaryCard({ summary }: { summary: DashboardSummary }) {
  const text = useTranslations("dashboard");
  const { number } = useFormatter();
  const published = summary.posts.published + summary.pages.published;
  const draftLabel =
    summary.drafts === 1
      ? text("draftCountOne")
      : text("draftCountOther", { count: number(summary.drafts) });
  const segments = [
    {
      count: published,
      label: text("countWithLabel", {
        count: number(published),
        label: text("legendPublished"),
      }),
      className: styles.segmentPublished,
    },
    {
      count: summary.drafts,
      label: draftLabel,
      className: styles.segmentDraft,
    },
    {
      count: summary.scheduled,
      label: text("countWithLabel", {
        count: number(summary.scheduled),
        label: text("legendScheduled"),
      }),
      className: styles.segmentScheduled,
    },
  ];
  const metrics = [
    {
      label: text("posts"),
      value: summary.posts.total,
      href: "/admin/posts",
    },
    {
      label: text("pages"),
      value: summary.pages.total,
      href: "/admin/pages",
    },
    {
      label: text("drafts"),
      value: summary.drafts,
      href: "/admin/posts?status=DRAFT",
    },
    {
      label: text("scheduledCount"),
      value: summary.scheduled,
      href: "/admin/posts?status=SCHEDULED",
    },
  ];
  const segmentSummary = segments.map(({ label }) => label).join(", ");

  return (
    <Section title={text("statistics")}>
      <ul className={styles.metrics}>
        {metrics.map(({ label, value, href }) => (
          <li key={href}>
            <Link href={href} className={styles.metric}>
              <span className={styles.metricLabel}>{label}</span>
              <span className={styles.metricValue}>{number(value)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div role="img" aria-label={segmentSummary} className={styles.segmentBar}>
        {segments.map(({ count, label, className }) => (
          <span
            key={label}
            aria-hidden="true"
            className={`${styles.segment} ${className}`}
            style={{ flexGrow: count }}
          />
        ))}
      </div>
      <ul className={styles.legend}>
        {segments.map(({ label, className }) => (
          <li key={label} className={styles.legendItem}>
            <span aria-hidden="true" className={`${styles.dot} ${className}`} />
            {label}
          </li>
        ))}
      </ul>
    </Section>
  );
}
