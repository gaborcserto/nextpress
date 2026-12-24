"use client";

import {
  DashboardSummarySchema,
  type DashboardSummary,
} from "@nextpress/shared/api-contracts";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestampWithZone } from "@/lib/settings/admin-date-time";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { DashboardActions } from "./DashboardActions";
import { DashboardBody } from "./DashboardBody";
import styles from "./DashboardScreen.module.css";

import type { RoleName } from "@/lib/auth/roles";

type DashboardAccount = {
  id: string;
  name: string | null;
  role: RoleName | null;
};

type GreetingKey = "greetingMorning" | "greetingAfternoon" | "greetingEvening";

async function fetchDashboard([url]: readonly [string, string, RoleName]) {
  const response = await jsonFetcher<unknown>(url, { cache: "no-store" });

  return DashboardSummarySchema.parse(response);
}

function subscribeToNothing() {
  return () => {};
}

function currentGreetingKey(): GreetingKey {
  const hour = new Date().getHours();

  if (hour < 12) {
    return "greetingMorning";
  }

  return hour < 18 ? "greetingAfternoon" : "greetingEvening";
}

/**
 * The time of day is only known on the client; the server snapshot keeps the
 * neutral greeting so hydration never disagrees with the rendered text.
 */
function useGreetingKey() {
  return useSyncExternalStore(
    subscribeToNothing,
    currentGreetingKey,
    () => null,
  );
}

function DraftLede({ drafts }: { drafts: number }) {
  const text = useTranslations("dashboard");

  if (drafts === 0) {
    return text("noDraftsWaiting");
  }

  const label =
    drafts === 1
      ? text("draftCountOne")
      : text("draftCountOther", { count: drafts });

  return (
    <>
      <Link href="/admin/posts?status=DRAFT" className={styles.ledeLink}>
        {label}
      </Link>{" "}
      {drafts === 1 ? text("draftIsWaiting") : text("draftsWaiting")}
    </>
  );
}

function DashboardLede({ summary }: { summary: DashboardSummary }) {
  const text = useTranslations("dashboard");
  const [nextPublication] = summary.scheduledContent;

  return (
    <p className={styles.lede}>
      <DraftLede drafts={summary.drafts} />{" "}
      {nextPublication ? (
        <>
          {text("nextPublication")}{" "}
          <AdminTimestampWithZone value={nextPublication.publishedAt} />
        </>
      ) : (
        text("nothingScheduled")
      )}
    </p>
  );
}

export default function DashboardScreen({
  account,
}: {
  account: DashboardAccount;
}) {
  const text = useTranslations("dashboard");
  const greetingKey = useGreetingKey() ?? "greetingDefault";
  const canEdit = account.role !== null && account.role !== "SUBSCRIBER";
  // Authors cannot edit the Homepage, because it has no author.
  const canEditHomepage = account.role === "ADMIN" || account.role === "EDITOR";
  const { data, error, isValidating, mutate } = useSWR(
    canEdit
      ? (["/api/admin/dashboard", account.id, account.role] as const)
      : null,
    fetchDashboard,
    { shouldRetryOnError: false },
  );

  return (
    <AdminPageLayout
      title={text(greetingKey, { name: account.name || text("publisher") })}
      description={data && <DashboardLede summary={data} />}
      actions={canEdit ? <DashboardActions translate={text} /> : undefined}
    >
      {!canEdit && (
        <p className="text-(--text-muted)">{text("editorialAccess")}</p>
      )}
      {canEdit && (
        <DashboardBody
          data={data}
          error={error}
          isValidating={isValidating}
          onRetry={() => void mutate()}
          translate={text}
          canEditHomepage={canEditHomepage}
        />
      )}
    </AdminPageLayout>
  );
}
