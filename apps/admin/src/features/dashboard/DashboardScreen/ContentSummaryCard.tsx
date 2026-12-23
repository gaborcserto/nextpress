import Link from "next/link";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { Section } from "@/ui/primitives";

import styles from "./DashboardScreen.module.css";

import type { DashboardSummary } from "@nextpress/shared/api-contracts";

import type { DashboardText } from "./dashboard-text";

type Segment = { count: number; label: string; className: string };

// The published, draft and scheduled counts as one proportional bar with a legend.
function segmentsOf(
  summary: DashboardSummary,
  text: DashboardText,
  number: (value: number) => string,
): Segment[] {
  const published = summary.posts.published + summary.pages.published;
  const draftLabel =
    summary.drafts === 1
      ? text("draftCountOne")
      : text("draftCountOther", { count: number(summary.drafts) });

  return [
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
}

export function ContentSummaryCard({ summary }: { summary: DashboardSummary }) {
  const text = useTranslations("dashboard");
  const { number } = useFormatter();
  const segments = segmentsOf(summary, text, number);

  return (
    <Section title={text("statistics")}>
      <ContentMetrics summary={summary} text={text} number={number} />
      <div
        role="img"
        aria-label={segments.map(({ label }) => label).join(", ")}
        className={styles.segmentBar}
      >
        {segments.map(({ count, className }, index) => (
          <span
            key={index}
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

// Totals that link to the matching filtered list.
function ContentMetrics({
  summary,
  text,
  number,
}: {
  summary: DashboardSummary;
  text: DashboardText;
  number: (value: number) => string;
}) {
  const metrics = [
    { label: text("posts"), value: summary.posts.total, href: "/admin/posts" },
    { label: text("pages"), value: summary.pages.total, href: "/admin/pages" },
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

  return (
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
  );
}
