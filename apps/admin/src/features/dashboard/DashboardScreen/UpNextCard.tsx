import Link from "next/link";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  useAdminDateLocale,
  useAdminSiteDateTime,
  AdminTimestampWithZone,
} from "@/lib/settings/admin-date-time";
import { Section } from "@/ui/primitives";

import { editorPath, scheduledListPath } from "./dashboard-content";
import { DashboardActionLink } from "./DashboardActionLink";
import styles from "./DashboardScreen.module.css";

import type { DashboardSummary } from "@nextpress/shared/api-contracts";

type ScheduledItem = DashboardSummary["scheduledContent"][number];

function DateTile({ value }: { value: string }) {
  const locale = useAdminDateLocale();
  const { timeZone } = useAdminSiteDateTime();
  const date = new Date(value);
  const month = new Intl.DateTimeFormat(locale, {
    timeZone,
    month: "short",
  }).format(date);
  const day = new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "numeric",
  }).format(date);

  return (
    <span aria-hidden="true" className={styles.dateTile}>
      <span className={styles.dateMonth}>{month}</span>
      <span className={styles.dateDay}>{day}</span>
    </span>
  );
}

export function UpNextCard({ item }: { item: ScheduledItem | undefined }) {
  const text = useTranslations("dashboard");

  return (
    <Section title={text("upNext")}>
      {item ? (
        <Link href={editorPath(item)} className={styles.upNext}>
          <DateTile value={item.publishedAt} />
          <span className="min-w-0">
            <span className={styles.itemTitle}>{item.title}</span>
            <span className={styles.itemMeta}>
              {item.type === "POST" ? text("post") : text("page")}
              {" · "}
              <AdminTimestampWithZone value={item.publishedAt} />
            </span>
          </span>
        </Link>
      ) : (
        <p className={styles.empty}>{text("nothingScheduled")}</p>
      )}
      <DashboardActionLink
        href={scheduledListPath(item?.type ?? "POST")}
        label={text("viewScheduled")}
        footer
      />
    </Section>
  );
}
