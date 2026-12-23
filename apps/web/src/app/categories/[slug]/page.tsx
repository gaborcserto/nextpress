import {
  TaxonomyArchive,
  taxonomyArchiveMetadata,
} from "@/components/public-content/TaxonomyArchive";
import { PublicWebsiteShell } from "@/components/public-shell/PublicWebsiteShell";

import type { Metadata } from "next";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  return taxonomyArchiveMetadata({ ...props, type: "CATEGORY" });
}

export default function TaxonomyPage(props: PageProps) {
  return (
    <PublicWebsiteShell>
      <TaxonomyArchive {...props} type="CATEGORY" />
    </PublicWebsiteShell>
  );
}
