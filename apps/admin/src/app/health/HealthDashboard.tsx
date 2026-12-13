"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FiActivity, FiClock, FiRefreshCw, FiServer } from "react-icons/fi";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives/Alert";
import { AdminButton } from "@/ui/primitives/Buttons";

type HealthDashboardProps = {
  environment: string;
  deployment: string;
};

type CheckState = "loading" | "available" | "unavailable";

async function fetchHealth(signal: AbortSignal) {
  const startedAt = performance.now();
  const response = await fetch("/api/health", { cache: "no-store", signal });
  const body: unknown = await response.json();

  if (
    !response.ok ||
    typeof body !== "object" ||
    body === null ||
    !("status" in body) ||
    body.status !== "ok"
  ) {
    throw new Error("Health check returned an unexpected response.");
  }

  return {
    elapsed: Math.round(performance.now() - startedAt),
    checkedAt: Date.now(),
  };
}

export default function HealthDashboard({
  environment,
  deployment,
}: HealthDashboardProps) {
  const translate = useTranslations();
  const { date, number } = useFormatter();

  const [state, setState] = useState<CheckState>("loading");
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [lastSuccessfulCheck, setLastSuccessfulCheck] = useState<number | null>(
    null,
  );
  const [error, setError] = useState(false);

  const request = useRef<AbortController | null>(null);

  const checkHealth = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;

    return fetchHealth(controller.signal)
      .then(({ elapsed, checkedAt }) => {
        if (!controller.signal.aborted) {
          setResponseTime(elapsed);
          setLastSuccessfulCheck(checkedAt);
          setState("available");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState("unavailable");
          setError(true);
        }
      });
  }, []);

  useEffect(() => {
    void checkHealth();

    return () => request.current?.abort();
  }, [checkHealth]);

  const refreshHealth = () => {
    setState("loading");
    setError(false);
    setResponseTime(null);
    void checkHealth();
  };

  const available = state === "available";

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
            onClick={refreshHealth}
            disabled={state === "loading"}
          >
            <FiRefreshCw
              aria-hidden="true"
              className={state === "loading" ? "animate-spin" : ""}
            />
            {state === "loading"
              ? translate("health.checkingBusy")
              : translate("general.actions.refresh")}
          </AdminButton>
        </header>

        {error ? (
          <Alert status="error" message={translate("health.requestFailed")} />
        ) : null}

        <section
          aria-label={translate("health.metrics")}
          className="grid gap-4 sm:grid-cols-2"
        >
          <article className="admin-surface grid content-start gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-3 text-(--text-muted)">
              <FiActivity aria-hidden="true" />
              <h2 className="font-medium">
                {translate("health.availability")}
              </h2>
            </div>
            <p
              aria-live="polite"
              className="flex items-center gap-2 text-2xl font-semibold"
            >
              {state === "loading" ? (
                <span className="admin-spinner" aria-hidden="true" />
              ) : null}
              {state === "loading"
                ? translate("health.checking")
                : available
                  ? translate("health.available")
                  : translate("health.unavailable")}
            </p>
            <p className="text-sm text-(--text-muted)">
              {translate("health.livenessEndpoint")}
            </p>
          </article>

          <article className="admin-surface grid content-start gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-3 text-(--text-muted)">
              <FiClock aria-hidden="true" />
              <h2 className="font-medium">
                {translate("health.responseTime")}
              </h2>
            </div>
            <p className="text-2xl font-semibold">
              {responseTime === null
                ? translate("health.unknown")
                : `${number(responseTime)} ms`}
            </p>
            <p className="text-sm text-(--text-muted)">
              {translate("health.measured")}
            </p>
          </article>

          <article className="admin-surface grid content-start gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-3 text-(--text-muted)">
              <FiClock aria-hidden="true" />
              <h2 className="font-medium">{translate("health.lastSuccess")}</h2>
            </div>
            <p className="text-lg font-semibold">
              {lastSuccessfulCheck === null
                ? translate("health.unknown")
                : date(lastSuccessfulCheck, {
                    dateStyle: "short",
                    timeStyle: "medium",
                  })}
            </p>
            <p className="text-sm text-(--text-muted)">
              {translate("health.checkHint")}
            </p>
          </article>

          <article className="admin-surface grid content-start gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-3 text-(--text-muted)">
              <FiServer aria-hidden="true" />
              <h2 className="font-medium">{translate("health.environment")}</h2>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-(--text-muted)">
                {translate("health.runtime")}
              </dt>
              <dd className="font-medium">
                {environment === "Unknown"
                  ? translate("health.unknown")
                  : environment}
              </dd>
              <dt className="text-(--text-muted)">
                {translate("health.deployment")}
              </dt>
              <dd className="font-medium">
                {deployment === "Unknown"
                  ? translate("health.unknown")
                  : deployment}
              </dd>
            </dl>
          </article>
        </section>

        <p className="text-sm text-(--text-muted)">
          {translate("health.livenessHint")}
        </p>
      </div>
    </main>
  );
}
