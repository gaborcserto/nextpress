"use client";

import {
  DashboardSummarySchema,
  type DashboardSummary,
} from "@nextpress/shared/api-contracts";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { FaPlus, FaUpload } from "react-icons/fa";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestampWithZone } from "@/lib/settings/admin-date-time";
import { DataListLoading } from "@/ui/components/DataList";
import { AdminAsyncButton, Alert, LinkButton } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { ContentHealthCard } from "./ContentHealthCard";
import { ContentSummaryCard } from "./ContentSummaryCard";
import { ContinueEditingCard } from "./ContinueEditingCard";
import styles from "./DashboardScreen.module.css";
import { RecentlyUpdatedCard } from "./RecentlyUpdatedCard";
import { RecentMediaCard } from "./RecentMediaCard";
import { UpNextCard } from "./UpNextCard";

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
  const { data, error, isValidating, mutate } = useSWR(
    canEdit
      ? (["/api/admin/dashboard", account.id, account.role] as const)
      : null,
    fetchDashboard,
    { shouldRetryOnError: false },
  );

  return (
    <AdminPageLayout
      title={text(greetingKey, {
        name: account.name || text("publisher"),
      })}
      description={data && <DashboardLede summary={data} />}
      actions={
        canEdit ? (
          <>
            <LinkButton href="/admin/posts/new" color="primary">
              <FaPlus aria-hidden="true" />
              {text("newPost")}
            </LinkButton>
            <LinkButton href="/admin/pages/new" variant="outline">
              <FaPlus aria-hidden="true" />
              {text("newPage")}
            </LinkButton>
            <LinkButton href="/admin/media" variant="outline">
              <FaUpload aria-hidden="true" />
              {text("uploadMedia")}
            </LinkButton>
          </>
        ) : undefined
      }
    >
      {!canEdit && (
        <p className="text-(--text-muted)">{text("editorialAccess")}</p>
      )}
      {canEdit && error && (
        <div className="grid justify-items-start gap-3">
          <Alert status="error" message={text("loadError")} />
          <AdminAsyncButton
            size="sm"
            loading={isValidating}
            loadingLabel={text("retrying")}
            onClick={() => void mutate()}
          >
            {text("retry")}
          </AdminAsyncButton>
        </div>
      )}
      {canEdit && !error && !data && (
        <DataListLoading label="dashboard" message={text("loading")} />
      )}
      {canEdit && !error && data && (
        <div className={styles.dashboard}>
          <div className={styles.split}>
            <ContentSummaryCard summary={data} />
            <UpNextCard item={data.scheduledContent[0]} />
          </div>
          <div className={styles.splitReverse}>
            <ContinueEditingCard
              drafts={data.recentDrafts}
              draftCount={data.drafts}
            />
            <RecentlyUpdatedCard items={data.recentContent} />
          </div>
          <div className={styles.split}>
            <ContentHealthCard health={data.contentHealth} />
            <RecentMediaCard enabled={canEdit} />
          </div>
        </div>
      )}
    </AdminPageLayout>
  );
}
