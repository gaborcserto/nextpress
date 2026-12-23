import { FiActivity, FiClock, FiServer } from "react-icons/fi";

import { useFormatter } from "@/lib/i18n/use-translations";

import { HealthCard } from "./HealthCard";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { HealthCheckState } from "./use-health-check";

type HealthMetricsProps = {
  check: HealthCheckState;
  environment: string;
  deployment: string;
  translate: AdminTranslate;
};

// The four readings: availability, response time, last success, and the deployed environment.
export function HealthMetrics({
  check,
  environment,
  deployment,
  translate,
}: HealthMetricsProps) {
  return (
    <section
      aria-label={translate("health.metrics")}
      className="grid gap-4 sm:grid-cols-2"
    >
      <AvailabilityCard check={check} translate={translate} />
      <ResponseTimeCard check={check} translate={translate} />
      <LastSuccessCard check={check} translate={translate} />
      <EnvironmentCard
        environment={environment}
        deployment={deployment}
        translate={translate}
      />
    </section>
  );
}

function AvailabilityCard({
  check,
  translate,
}: Pick<HealthMetricsProps, "check" | "translate">) {
  return (
    <HealthCard
      icon={FiActivity}
      title={translate("health.availability")}
      hint={translate("health.livenessEndpoint")}
    >
      <p
        aria-live="polite"
        className="flex items-center gap-2 text-2xl font-semibold"
      >
        {check.state === "loading" ? (
          <span className="admin-spinner" aria-hidden="true" />
        ) : null}
        {check.state === "loading"
          ? translate("health.checking")
          : check.state === "available"
            ? translate("health.available")
            : translate("health.unavailable")}
      </p>
    </HealthCard>
  );
}

function ResponseTimeCard({
  check,
  translate,
}: Pick<HealthMetricsProps, "check" | "translate">) {
  const { number } = useFormatter();

  return (
    <HealthCard
      icon={FiClock}
      title={translate("health.responseTime")}
      hint={translate("health.measured")}
    >
      <p className="text-2xl font-semibold">
        {check.responseTime === null
          ? translate("health.unknown")
          : `${number(check.responseTime)} ms`}
      </p>
    </HealthCard>
  );
}

function LastSuccessCard({
  check,
  translate,
}: Pick<HealthMetricsProps, "check" | "translate">) {
  const { date } = useFormatter();

  return (
    <HealthCard
      icon={FiClock}
      title={translate("health.lastSuccess")}
      hint={translate("health.checkHint")}
    >
      <p className="text-lg font-semibold">
        {check.lastSuccessfulCheck === null
          ? translate("health.unknown")
          : date(check.lastSuccessfulCheck, {
              dateStyle: "short",
              timeStyle: "medium",
            })}
      </p>
    </HealthCard>
  );
}

function EnvironmentCard({
  environment,
  deployment,
  translate,
}: Pick<HealthMetricsProps, "environment" | "deployment" | "translate">) {
  const unknown = translate("health.unknown");

  return (
    <HealthCard icon={FiServer} title={translate("health.environment")}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-(--text-muted)">{translate("health.runtime")}</dt>
        <dd className="font-medium">
          {environment === "Unknown" ? unknown : environment}
        </dd>
        <dt className="text-(--text-muted)">
          {translate("health.deployment")}
        </dt>
        <dd className="font-medium">
          {deployment === "Unknown" ? unknown : deployment}
        </dd>
      </dl>
    </HealthCard>
  );
}
