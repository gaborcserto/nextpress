import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getTranslations } from "@/lib/i18n/server";

import "./swagger-ui.css";

import SwaggerUiLoader from "./swagger-ui-loader";

export const dynamic = "force-dynamic";

export default async function ApiDocsPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  const translate = await getTranslations();
  const requestHeaders = await headers();
  const nonce = requestHeaders
    .get("Content-Security-Policy")
    ?.match(/'nonce-([^']+)'/)?.[1];

  return (
    <main className="api-docs min-h-screen min-w-0 px-3 py-6 sm:px-6">
      <header className="mx-auto mb-6 max-w-7xl space-y-3">
        <h1 className="text-3xl font-bold">NextPress API</h1>
        <p>{translate("apiDocs.introduction")}</p>
        <p
          role="alert"
          className="rounded border border-warning bg-warning/20 p-4 font-semibold"
        >
          {translate("apiDocs.warning")}
        </p>
        <Link prefetch={false} className="link" href="/api/openapi">
          {translate("apiDocs.viewJson")}
        </Link>
      </header>
      <section
        aria-label={translate("apiDocs.interactive")}
        className="swagger-ui-surface mx-auto max-w-7xl"
      >
        <div id="swagger-ui" />
      </section>
      <SwaggerUiLoader nonce={nonce} />
    </main>
  );
}
