import { getNamespaceTranslations } from "@/lib/i18n/server";

import HealthDashboard from "./HealthDashboard";

export async function generateMetadata() {
  const translate = await getNamespaceTranslations("health");

  return { title: `${translate("tabTitle")} | NextPress Admin` };
}

const environments = ["development", "production", "test"] as const;

function safeValue(value: string | undefined, allowed: readonly string[]) {
  return value && allowed.some((candidate) => candidate === value)
    ? value
    : "Unknown";
}

export default function HealthPage() {
  return (
    <HealthDashboard
      environment={safeValue(process.env.NODE_ENV, environments)}
      deployment="Unknown"
    />
  );
}
