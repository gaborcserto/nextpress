"use client";

import { FiRefreshCw } from "react-icons/fi";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives/Alert";
import { AdminButton } from "@/ui/primitives/Buttons";

import { HealthMetrics } from "./HealthMetrics";
import { useHealthCheck } from "./use-health-check";

type HealthDashboardProps = {
  environment: string;
  deployment: string;
};

// Public liveness page: the current availability, response time, and the last good check.
export default function HealthDashboard({
  environment,
  deployment,
}: HealthDashboardProps) {
  const translate = useTranslations();
  const check = useHealthCheck();

  return (
    <main className="min-h-screen bg-(--surface-subtle) px-4 py-8 text-(--text-primary) sm:px-8 sm:py-12">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <a
              href="/auth/sign-in"
              className="text-sm font-medium text-(--accent-text) hover:underline"
            >
              NextPress Admin
            </a>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              {translate("health.title")}
            </h1>
            <p className="mt-2 max-w-xl text-(--text-muted)">
              {translate("health.description")}
            </p>
          </div>
          <AdminButton
            type="button"
            color="primary"
            className="min-h-11 self-start sm:self-auto"
            onClick={check.refreshHealth}
            disabled={check.state === "loading"}
          >
            <FiRefreshCw
              aria-hidden="true"
              className={check.state === "loading" ? "animate-spin" : ""}
            />
            {check.state === "loading"
              ? translate("health.checkingBusy")
              : translate("general.actions.refresh")}
          </AdminButton>
        </header>

        {check.error ? (
          <Alert status="error" message={translate("health.requestFailed")} />
        ) : null}

        <HealthMetrics
          check={check}
          environment={environment}
          deployment={deployment}
          translate={translate}
        />

        <p className="text-sm text-(--text-muted)">
          {translate("health.livenessHint")}
        </p>
      </div>
    </main>
  );
}
