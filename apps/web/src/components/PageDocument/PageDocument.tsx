import { getDocumentListing } from "@/lib/content/document-listing.server";

import { DocumentListingItems, PageDocumentView } from "./PageDocumentView";

import type { PageDocument as Document } from "@nextpress/shared/page-document";

import type { DocumentListingProps } from "./PageDocumentView";

async function DocumentListing(props: DocumentListingProps) {
  const listing = await getDocumentListing(props);

  return <DocumentListingItems items={listing.items} />;
}

export function PageDocument({
  document,
  gifMediaIds,
}: {
  document: Document;
  gifMediaIds?: readonly string[];
}) {
  return (
    <PageDocumentView
      document={document}
      Listing={DocumentListing}
      gifMediaIds={gifMediaIds}
    />
  );
}
