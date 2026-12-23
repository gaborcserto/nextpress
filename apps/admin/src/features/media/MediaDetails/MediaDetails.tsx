import {
  MediaDetailsSchema,
  type MediaDetails as Asset,
} from "@nextpress/shared/media";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminAsyncButton } from "@/ui/primitives";

import styles from "./MediaDetails.module.css";
import { MetadataForm } from "./MetadataForm";

async function fetchDetails(url: string) {
  return MediaDetailsSchema.parse(
    await jsonFetcher<unknown>(url, { cache: "no-store" }),
  );
}

/**
 * Details for one media record, shown beside the library grid or inside the
 * editor picker. Alt text, copy, rename, move and delete stay visible; the
 * remaining metadata sits in a disclosure so the panel stays short.
 */
export function MediaDetails({
  id,
  onClose,
  onChange,
  onDelete,
  onMove,
  onUse,
}: {
  id: string;
  onClose: () => void;
  onChange: () => void;
  onDelete: () => void;
  onMove?: (id: string) => void;
  onUse?: (asset: Asset) => void;
}) {
  const text = useTranslations("media");
  const endpoint = `/api/media/${id}/metadata`;
  const { data, error, isValidating, mutate } = useSWR(endpoint, fetchDetails, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  });

  return (
    <aside className={styles.panel} aria-label={text("details")}>
      {error && (
        <LoadFailure loading={isValidating} onRetry={() => void mutate()} />
      )}
      {!data && !error && <p role="status">{text("loading")}</p>}
      {data && (
        <MetadataForm
          key={id}
          asset={data}
          endpoint={endpoint}
          onChange={onChange}
          onClose={onClose}
          onDelete={onDelete}
          onMove={onMove}
          onUse={onUse}
        />
      )}
    </aside>
  );
}

function LoadFailure({
  loading,
  onRetry,
}: {
  loading: boolean;
  onRetry: () => void;
}) {
  const text = useTranslations("media");

  return (
    <div className="grid justify-items-start gap-2">
      <p role="alert">{text("loadError")}</p>
      <AdminAsyncButton
        type="button"
        variant="outline"
        loading={loading}
        loadingLabel={text("retrying")}
        onClick={onRetry}
      >
        {text("retry")}
      </AdminAsyncButton>
    </div>
  );
}
