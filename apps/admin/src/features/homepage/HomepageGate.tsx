"use client";

import { HomepageSelectionSchema } from "@nextpress/shared/api-contracts";
import { useEffect, useState, type ReactNode } from "react";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";

type GateState =
  | { status: "loading" }
  | { status: "ready"; id: string }
  | { status: "missing" }
  | { status: "failed" };

/**
 * The Homepage is one page, found through the API's homepage selector. Its screens render only once
 * that page is known, so the editor and the revisions share a single source for the Homepage id.
 */
export function HomepageGate({
  children,
}: {
  children: (homepageId: string) => ReactNode;
}) {
  const translate = useTranslations();
  const [state, setState] = useState<GateState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    jsonFetcher<unknown>("/api/pages?select=homepage", {
      signal: controller.signal,
    })
      .then((body) => {
        const { id } = HomepageSelectionSchema.parse(body);

        setState(id ? { status: "ready", id } : { status: "missing" });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: "failed" });
        }
      });

    return () => controller.abort();
  }, []);

  if (state.status === "loading") {
    return <p role="status">{translate("general.loading")}</p>;
  }

  if (state.status === "failed") {
    return <p role="alert">{translate("homepage.openFailed")}</p>;
  }

  if (state.status === "missing") {
    return <p>{translate("homepage.noHomePage")}</p>;
  }

  return <>{children(state.id)}</>;
}
