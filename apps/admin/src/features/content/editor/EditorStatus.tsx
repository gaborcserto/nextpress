import { ApiRequestError } from "@/lib/api/client";
import { Alert } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

export type EditorStatusKind = "error" | "loading" | "notFound";

export type EditorStatusMessages = Record<EditorStatusKind, string>;

// Decides whether the editor shows a state instead of the form. A 404 on a new record is
// not a failure; it is the normal state before the first save.
export function editorStatusOf({
  error,
  isEdit,
  isLoading,
  missing,
  messages,
}: {
  error: unknown;
  isEdit: boolean;
  isLoading: boolean;
  missing: boolean;
  messages: EditorStatusMessages;
}): { kind: EditorStatusKind; message: string } | null {
  if (error && !(error instanceof ApiRequestError && error.status === 404)) {
    return { kind: "error", message: messages.error };
  }

  if (isEdit && isLoading) {
    return { kind: "loading", message: messages.loading };
  }

  if (isEdit && missing) {
    return { kind: "notFound", message: messages.notFound };
  }

  return null;
}

type EditorStatusProps = {
  kind: EditorStatusKind;
  message: string;
  title: string;
  subtitle: string;
};

// The editor page while the record is unavailable: a load failure, a pending load, or a missing record.
export function EditorStatus({
  kind,
  message,
  title,
  subtitle,
}: EditorStatusProps) {
  return (
    <AdminPageLayout title={title} description={subtitle}>
      {kind === "error" && <Alert status="error" message={message} />}
      {kind === "loading" && (
        <div className="flex items-center gap-2" role="status">
          <span className="admin-spinner" aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}
      {kind === "notFound" && (
        <div className="py-10 text-center text-(--text-muted)">{message}</div>
      )}
    </AdminPageLayout>
  );
}
