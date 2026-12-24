import { DataListLoading } from "@/ui/components/DataList";
import { AdminAsyncButton, Alert } from "@/ui/primitives";

import { ContentHealthCard } from "./ContentHealthCard";
import { ContentSummaryCard } from "./ContentSummaryCard";
import { ContinueEditingCard } from "./ContinueEditingCard";
import styles from "./DashboardScreen.module.css";
import { RecentlyUpdatedCard } from "./RecentlyUpdatedCard";
import { RecentMediaCard } from "./RecentMediaCard";
import { UpNextCard } from "./UpNextCard";

import type { DashboardSummary } from "@nextpress/shared/api-contracts";

import type { DashboardText } from "./dashboard-text";

type DashboardBodyProps = {
  data: DashboardSummary | undefined;
  error: unknown;
  isValidating: boolean;
  onRetry: () => void;
  translate: DashboardText;
  canEditHomepage: boolean;
};

// Loading, failure with a retry, or the dashboard cards once the summary has loaded.
export function DashboardBody({
  data,
  error,
  isValidating,
  onRetry,
  translate,
  canEditHomepage,
}: DashboardBodyProps) {
  if (error) {
    return (
      <div className="grid justify-items-start gap-3">
        <Alert status="error" message={translate("loadError")} />
        <AdminAsyncButton
          size="sm"
          loading={isValidating}
          loadingLabel={translate("retrying")}
          onClick={onRetry}
        >
          {translate("retry")}
        </AdminAsyncButton>
      </div>
    );
  }

  if (!data) {
    return <DataListLoading label="dashboard" message={translate("loading")} />;
  }

  return (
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
        <RecentlyUpdatedCard
          items={data.recentContent}
          canEditHomepage={canEditHomepage}
        />
      </div>
      <div className={`${styles.split} ${styles.splitStart}`}>
        <ContentHealthCard health={data.contentHealth} />
        <RecentMediaCard enabled />
      </div>
    </div>
  );
}
