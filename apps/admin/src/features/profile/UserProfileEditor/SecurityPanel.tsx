"use client";

import { useState } from "react";
import useSWR from "swr";

import { authClient, useSession } from "@/lib/auth/auth-client";
import { useFormatter } from "@/lib/i18n/use-translations";
import { AdminButton, Alert } from "@/ui/primitives";
import { ExpandablePanel } from "@/ui/primitives/ExpandablePanel";

import { PasswordChangeForm } from "./PasswordChangeForm";
import { authFailure, isStaleSession, ReauthNotice } from "./ReauthNotice";

import type { AdminTranslate } from "@/lib/i18n/messages";

type SessionRow = {
  id: string;
  token: string;
  createdAt: Date | string;
  userAgent?: string | null;
  ipAddress?: string | null;
};

// Only the signed-in user's own security settings. Tokens are used for revocation and never rendered.
export function SecurityPanel({ translate }: { translate: AdminTranslate }) {
  // The provider and session lists are requested only once the panel is opened, so a collapsed profile makes no such calls.
  const [opened, setOpened] = useState(false);

  return (
    <ExpandablePanel
      title={translate("profile.security")}
      description={translate("profile.securityHint")}
      onToggle={(open) => {
        if (open) {
          setOpened(true);
        }
      }}
    >
      <div className="grid gap-8 pt-2">
        <div className="grid gap-3">
          <h3 className="text-sm font-semibold">
            {translate("profile.changePassword")}
          </h3>
          <PasswordChangeForm translate={translate} />
        </div>
        <ConnectedProviders translate={translate} enabled={opened} />
        <ActiveSessions translate={translate} enabled={opened} />
      </div>
    </ExpandablePanel>
  );
}

function ConnectedProviders({
  translate,
  enabled,
}: {
  translate: AdminTranslate;
  enabled: boolean;
}) {
  const { data, error, isLoading } = useSWR(
    enabled ? "auth:accounts" : null,
    async () => {
      const result = await authClient.listAccounts();

      if (result.error) {
        throw authFailure(result.error, "accounts unavailable");
      }

      return result.data ?? [];
    },
  );

  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold">
        {translate("profile.connectedProviders")}
      </h3>
      {isLoading && (
        <p role="status" className="text-sm text-(--text-muted)">
          {translate("users.loading")}
        </p>
      )}
      {error &&
        (isStaleSession(error) ? (
          <ReauthNotice translate={translate} />
        ) : (
          <Alert
            status="error"
            message={translate("profile.securityLoadError")}
          />
        ))}
      {data && data.length === 0 && (
        <p className="text-sm text-(--text-muted)">
          {translate("profile.noProviders")}
        </p>
      )}
      {data && data.length > 0 && (
        <ul className="grid gap-2 text-sm">
          {data.map((account) => (
            <li
              key={account.id}
              className="flex items-center justify-between gap-3"
            >
              <span>{providerLabel(account.providerId, translate)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ActiveSessions({
  translate,
  enabled,
}: {
  translate: AdminTranslate;
  enabled: boolean;
}) {
  const format = useFormatter();
  const { data: current } = useSession();
  const currentToken = current?.session.token;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { data, error, isLoading, mutate } = useSWR(
    enabled ? "auth:sessions" : null,
    async () => {
      const result = await authClient.listSessions();

      if (result.error) {
        throw authFailure(result.error, "sessions unavailable");
      }

      return (result.data ?? []) as SessionRow[];
    },
  );

  async function revoke(token: string) {
    setBusy(true);
    setProblem(null);

    try {
      const { error: revokeError } = await authClient.revokeSession({ token });

      if (revokeError) {
        setProblem(translate("profile.sessionRevokeError"));

        return;
      }

      await mutate();
    } catch {
      setProblem(translate("profile.sessionRevokeError"));
    } finally {
      setBusy(false);
    }
  }

  async function revokeOthers() {
    setBusy(true);
    setProblem(null);

    try {
      const { error: revokeError } = await authClient.revokeOtherSessions();

      if (revokeError) {
        setProblem(translate("profile.sessionRevokeError"));

        return;
      }

      await mutate();
    } catch {
      setProblem(translate("profile.sessionRevokeError"));
    } finally {
      setBusy(false);
    }
  }

  const others =
    data?.filter((session) => session.token !== currentToken) ?? [];

  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold">
        {translate("profile.activeSessions")}
      </h3>
      {isLoading && (
        <p role="status" className="text-sm text-(--text-muted)">
          {translate("users.loading")}
        </p>
      )}
      {error &&
        (isStaleSession(error) ? (
          <ReauthNotice translate={translate} />
        ) : (
          <Alert
            status="error"
            message={translate("profile.securityLoadError")}
          />
        ))}
      {problem && <Alert status="error" message={problem} />}
      {data && (
        <ul className="grid gap-3 text-sm">
          {data.map((session) => {
            const isCurrent = session.token === currentToken;

            return (
              <li
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate">
                    {isCurrent
                      ? translate("profile.currentSession")
                      : translate("profile.otherSession")}
                  </span>
                  <span className="text-xs text-(--text-muted)">
                    {format.date(new Date(session.createdAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </span>
                {!isCurrent && (
                  <AdminButton
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void revoke(session.token)}
                  >
                    {translate("profile.revokeSession")}
                  </AdminButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {others.length > 0 && (
        <div>
          <AdminButton
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void revokeOthers()}
          >
            {translate("profile.revokeOtherSessions")}
          </AdminButton>
        </div>
      )}
    </div>
  );
}

function providerLabel(providerId: string, translate: AdminTranslate) {
  if (providerId === "credential") {
    return translate("profile.passwordSignIn");
  }

  return providerId.charAt(0).toUpperCase() + providerId.slice(1);
}
