import { MediaMetadataSchema } from "@nextpress/shared/media";
import { FaImage } from "react-icons/fa";
import useSWR from "swr";
import { z } from "zod";

import { MediaThumbnail } from "@/features/media/MediaThumbnail";
import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert, Section } from "@/ui/primitives";

import { DashboardActionLink } from "./DashboardActionLink";
import styles from "./DashboardScreen.module.css";

const recentMediaUrl = "/api/media/library?sort=createdAt&direction=desc";
const recentMediaLimit = 2;
const RecentMediaSchema = z.object({
  items: z.array(MediaMetadataSchema),
});

async function fetchRecentMedia(url: string) {
  const response = await jsonFetcher<unknown>(url, { cache: "no-store" });

  return RecentMediaSchema.parse(response).items;
}

export function RecentMediaCard({ enabled }: { enabled: boolean }) {
  const text = useTranslations("dashboard");
  const general = useTranslations("general");
  const { data, error } = useSWR(
    enabled ? recentMediaUrl : null,
    fetchRecentMedia,
    { shouldRetryOnError: false },
  );

  return (
    <Section title={general("navigation.media")}>
      {error && <Alert status="error" message={text("mediaLoadError")} />}
      <div className={styles.mediaGrid}>
        {(data ?? []).slice(0, recentMediaLimit).map((asset) => (
          <div key={asset.id} className={styles.mediaTile}>
            <MediaThumbnail asset={asset} />
          </div>
        ))}
        {Array.from(
          {
            length: Math.max(
              0,
              recentMediaLimit - (data ?? []).slice(0, recentMediaLimit).length,
            ),
          },
          (_, index) => (
            <span
              key={index}
              className={styles.mediaPlaceholder}
              aria-hidden="true"
            >
              <FaImage />
            </span>
          ),
        )}
      </div>
      <DashboardActionLink
        href="/admin/media"
        label={text("openMediaLibrary")}
        footer
      />
    </Section>
  );
}
