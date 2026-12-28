"use client";

import { passwordSchema } from "@nextpress/shared/auth-policy";
import { useState, type FormEvent } from "react";

import { authClient } from "@/lib/auth/auth-client";
import { Alert, Input, AdminAsyncButton } from "@/ui/primitives";

import { isStaleSession, ReauthNotice } from "./ReauthNotice";

import type { AdminTranslate } from "@/lib/i18n/messages";

// Password changes use Better Auth's own flow, which verifies the current password and revokes other sessions.
export function PasswordChangeForm({
  translate,
}: {
  translate: AdminTranslate;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [stale, setStale] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) {
      return;
    }

    setSaved(false);
    setStale(false);

    const parsed = passwordSchema.safeParse(next);

    if (!current) {
      setProblem(translate("profile.passwordCurrentRequired"));

      return;
    }

    if (!parsed.success) {
      setProblem(translate("profile.passwordPolicy"));

      return;
    }

    if (next !== confirm) {
      setProblem(translate("profile.passwordMismatch"));

      return;
    }

    setProblem(null);
    setSaving(true);

    try {
      const { error } = await authClient.changePassword({
        currentPassword: current,
        newPassword: next,
        revokeOtherSessions: true,
      });

      if (error) {
        setStale(isStaleSession(error));
        setProblem(translate("profile.passwordChangeError"));

        return;
      }

      setCurrent("");
      setNext("");
      setConfirm("");
      setSaved(true);
    } catch {
      setProblem(translate("profile.passwordChangeError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="grid max-w-md gap-4"
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <Input
        autoComplete="current-password"
        disabled={saving}
        label={translate("profile.currentPassword")}
        type="password"
        value={current}
        onChange={(event) => setCurrent(event.target.value)}
      />
      <Input
        autoComplete="new-password"
        disabled={saving}
        hint={translate("profile.passwordHint")}
        label={translate("profile.newPassword")}
        type="password"
        value={next}
        onChange={(event) => setNext(event.target.value)}
      />
      <Input
        autoComplete="new-password"
        disabled={saving}
        label={translate("profile.confirmPassword")}
        type="password"
        value={confirm}
        onChange={(event) => setConfirm(event.target.value)}
      />
      {stale ? (
        <ReauthNotice translate={translate} />
      ) : (
        problem && <Alert status="error" message={problem} />
      )}
      {saved && (
        <p role="status" className="text-sm text-(--status-success-text)">
          {translate("profile.passwordChanged")}
        </p>
      )}
      <div>
        <AdminAsyncButton
          type="submit"
          variant="outline"
          loading={saving}
          disabled={saving}
        >
          {translate("profile.changePassword")}
        </AdminAsyncButton>
      </div>
    </form>
  );
}
