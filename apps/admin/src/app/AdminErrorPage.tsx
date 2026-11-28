"use client";

import Link from "next/link";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";

const statusMessages = {
  404: ["errors.notFoundTitle", "errors.notFoundDescription"],
  500: ["errors.loadTitle", "errors.loadDescription"],
  503: ["errors.unavailableTitle", "errors.unavailableDescription"],
} as const;

export function AdminErrorPage({
  status,
  retry,
  insideShell = false,
}: {
  status: keyof typeof statusMessages;
  retry?: () => void;
  insideShell?: boolean;
}) {
  const translate = useTranslations();

  const [title, description] = statusMessages[status];
  const content = (
    <section aria-labelledby="admin-error-title">
      {!insideShell && <p className="admin-wordmark">NextPress</p>}
      <p className="my-3 text-5xl font-bold text-primary">{status}</p>
      <h1 id="admin-error-title" className="admin-page-title">
        {translate(title)}
      </h1>
      <p className="admin-page-description">{translate(description)}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {retry && (
          <AdminButton type="button" color="primary" onClick={retry}>
            {translate("general.tryAgain")}
          </AdminButton>
        )}
        <Link href="/admin" className="btn btn-outline" prefetch={false}>
          {translate("general.backToDashboard")}
        </Link>
      </div>
    </section>
  );

  if (insideShell) {
    return (
      <div className="grid place-items-center p-8 text-center">{content}</div>
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-base-200 p-6 text-center">
      {content}
    </main>
  );
}
