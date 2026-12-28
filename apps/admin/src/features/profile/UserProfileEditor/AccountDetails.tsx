import { useState } from "react";
import { FaCopy } from "react-icons/fa6";

import { useFormatter } from "@/lib/i18n/use-translations";
import { Section } from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";

import type { Profile } from "@nextpress/shared/api-contracts";

import type { AdminTranslate } from "@/lib/i18n/messages";

type AccountDetailsProps = {
  profile: Pick<Profile, "id" | "emailVerified" | "createdAt">;
  translate: AdminTranslate;
};

// Read-only facts about the account, as aligned label/value rows. Last sign-in is not shown: the API does not
// record it, so it is never guessed.
export function AccountDetails({ profile, translate }: AccountDetailsProps) {
  const format = useFormatter();
  const [copied, setCopied] = useState(false);
  const registered = profile.createdAt
    ? format.date(new Date(profile.createdAt), { dateStyle: "medium" })
    : translate("profile.notAvailable");

  async function copyId() {
    try {
      await navigator.clipboard.writeText(profile.id);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Section
      title={translate("profile.accountDetails")}
      className="shadow-(--shadow-rail) [&>header]:bg-(--surface-toolbar)"
    >
      <dl className="text-sm">
        <DetailRow label={translate("profile.emailVerification")}>
          {profile.emailVerified ? (
            <Badge data-publication-state="PUBLISHED">
              {translate("users.verified")}
            </Badge>
          ) : (
            <Badge className="admin-badge-muted">
              {translate("users.unverified")}
            </Badge>
          )}
        </DetailRow>
        <DetailRow label={translate("profile.registered")}>
          <span>{registered}</span>
        </DetailRow>
        <DetailRow label={translate("profile.userId")} stacked>
          <span className="flex min-w-0 items-center gap-2">
            <code className="min-w-0 break-all font-mono text-xs">
              {profile.id}
            </code>
            <button
              type="button"
              className="admin-button-square shrink-0"
              aria-label={translate("profile.copyUserId")}
              onClick={() => void copyId()}
            >
              <FaCopy aria-hidden="true" />
            </button>
          </span>
        </DetailRow>
      </dl>
      <p role="status" className="mt-2 text-xs text-(--text-muted)">
        {copied ? translate("profile.userIdCopied") : ""}
      </p>
    </Section>
  );
}

// One row: label and value side by side on wide panels, stacked on narrow ones, with a separator between rows.
// Long values such as the user ID always sit under their label, so they keep the full panel width.
function DetailRow({
  label,
  stacked = false,
  children,
}: {
  label: string;
  stacked?: boolean;
  children: React.ReactNode;
}) {
  const columns = stacked
    ? ""
    : "sm:grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)]";

  return (
    <div
      className={`grid gap-1 border-b border-(--surface-border) py-3 first:pt-0 last:border-b-0 last:pb-0 sm:items-center sm:gap-4 ${columns}`}
    >
      <dt className="text-(--text-muted)">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </div>
  );
}
