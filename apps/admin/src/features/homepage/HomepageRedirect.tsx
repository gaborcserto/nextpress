"use client";

import { HomepageSelectionSchema } from "@nextpress/shared/api-contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";

/**
 * The homepage is edited on its Home page. This route only finds that page and opens its editor, so
 * there is one place to edit, publish and revise the homepage.
 */
export function HomepageRedirect() {
  const translate = useTranslations();
  const router = useRouter();
  const [state, setState] = useState<"loading" | "missing" | "failed">(
    "loading",
  );

  useEffect(() => {
    const controller = new AbortController();

    jsonFetcher<unknown>("/api/pages?select=homepage", {
      signal: controller.signal,
    })
      .then((body) => {
        const { id } = HomepageSelectionSchema.parse(body);

        if (id) {
          router.replace(`/admin/pages/${id}`);
        } else {
          setState("missing");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState("failed");
        }
      });

    return () => controller.abort();
  }, [router]);

  if (state === "loading") {
    return <p role="status">{translate("general.loading")}</p>;
  }

  if (state === "failed") {
    return <p role="alert">{translate("homepage.openFailed")}</p>;
  }

  return (
    <div className="grid justify-items-start gap-3">
      <p>{translate("homepage.noHomePage")}</p>
      <Link href="/admin/pages/new" className="underline">
        {translate("homepage.createHomePage")}
      </Link>
    </div>
  );
}
