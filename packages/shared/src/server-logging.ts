import "server-only";

import { isRequestId } from "./request-correlation";
import { isRole, type RoleName } from "./roles";

const events = {
  "api.request.failed": {
    category: "operational",
    level: "error",
    outcome: "failure",
  },
  "api.request.rejected": {
    category: "operational",
    level: "warn",
    outcome: "denied",
  },
  "auth.operation.failed": {
    category: "operational",
    level: "warn",
    outcome: "failure",
  },
  "security.rate_limited": {
    category: "operational",
    level: "warn",
    outcome: "denied",
  },
  "media.cleanup_failed": {
    category: "operational",
    level: "error",
    outcome: "failure",
  },
  "media.variants_generation_failed": {
    category: "audit",
    level: "warn",
    outcome: "failure",
  },
  "admin.upstream.failed": {
    category: "operational",
    level: "error",
    outcome: "failure",
  },
  "public.upstream.failed": {
    category: "operational",
    level: "error",
    outcome: "failure",
  },
  "public.navigation.degraded": {
    category: "operational",
    level: "warn",
    outcome: "failure",
  },
  "public.status.base_fallback": {
    category: "operational",
    level: "warn",
    outcome: "failure",
  },
  "user.role.changed": { category: "audit", level: "info", outcome: "success" },
  "profile.updated": { category: "audit", level: "info", outcome: "success" },
  "user.profile.updated": {
    category: "audit",
    level: "info",
    outcome: "success",
  },
  "navigation.menu.created": {
    category: "audit",
    level: "info",
    outcome: "success",
  },
  "navigation.menu.updated": {
    category: "audit",
    level: "info",
    outcome: "success",
  },
  "navigation.menu.deleted": {
    category: "audit",
    level: "info",
    outcome: "success",
  },
  "page.hierarchy.updated": {
    category: "audit",
    level: "info",
    outcome: "success",
  },
  "user.deleted": { category: "audit", level: "info", outcome: "success" },
  "media.uploaded": { category: "audit", level: "info", outcome: "success" },
  "media.deleted": { category: "audit", level: "info", outcome: "success" },
  "revision.saved": { category: "audit", level: "info", outcome: "success" },
  "revision.transition": {
    category: "audit",
    level: "info",
    outcome: "success",
  },
} as const;

const reasons = [
  "authentication",
  "authorization",
  "validation",
  "database",
  "unexpected",
  "upstream",
  "transport",
  "timeout",
  "configuration",
  "contract",
] as const;
export type FailureCode = (typeof reasons)[number];
type LogService = "api" | "admin" | "web";

const operations = [
  "protected",
  "auth",
  "discovery",
  "public.settings",
  "public.content",
  "public.media",
  "forward",
  "media",
  "content",
  "taxonomy",
] as const;
export type LogOperation = (typeof operations)[number];

type OperationalFields = {
  requestId?: unknown;
  upstreamRequestId?: unknown;
  operation?: LogOperation;
  code?: FailureCode;
  status?: unknown;
  errorClass?: unknown;
  prismaCode?: unknown;
  constraint?: unknown;
};

type AuditTarget = {
  requestId?: string;
  operation?: LogOperation;
  // Only server-persisted entity identifiers belong in audit events.
  actorId: string;
  targetId: string;
};

type AuditFields = {
  "user.role.changed": AuditTarget & { role: RoleName };
  "profile.updated": AuditTarget;
  "user.profile.updated": AuditTarget;
  "navigation.menu.created": AuditTarget;
  "navigation.menu.updated": AuditTarget;
  "navigation.menu.deleted": AuditTarget;
  "page.hierarchy.updated": AuditTarget;
  "user.deleted": AuditTarget;
  "media.uploaded": AuditTarget;
  "media.variants_generation_failed": AuditTarget & {
    resultStatus: string;
    failedCount?: number;
  };
  "media.deleted": AuditTarget;
  "revision.saved": AuditTarget & { revisionId: string };
  "revision.transition": AuditTarget &
    (
      | { action: "restore"; revisionId: string }
      | { action: "publish" | "unpublish"; sourceRevisionId?: string }
    );
};
type AuditArguments = {
  [Event in keyof AuditFields]: [event: Event, fields: AuditFields[Event]];
}[keyof AuditFields];
type OperationalEvent = Exclude<keyof typeof events, keyof AuditFields>;
type LogFields = OperationalFields & {
  actorId?: unknown;
  targetId?: unknown;
  role?: unknown;
  action?: unknown;
  revisionId?: unknown;
  sourceRevisionId?: unknown;
  resultStatus?: unknown;
  failedCount?: unknown;
};

function safeDiagnostic(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(value)
    ? value
    : undefined;
}

function allowedValue<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return values.some((entry) => entry === value);
}

function isEntityId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ((value.length === 25 && /^c[a-z0-9]{24}$/.test(value)) ||
      (value.length === 32 && /^[a-zA-Z0-9]{32}$/.test(value)))
  );
}

export function writeServerLog(service: "api", ...entry: AuditArguments): void;
export function writeServerLog(
  service: LogService,
  event: OperationalEvent,
  fields?: OperationalFields,
): void;
export function writeServerLog(
  service: LogService,
  event: keyof typeof events,
  fields?: LogFields,
): void {
  if (
    !allowedValue(["api", "admin", "web"], service) ||
    !Object.hasOwn(events, event)
  ) {
    return;
  }

  const { category, level, outcome } = events[event];
  const values: LogFields = fields ?? {};
  const record = {
    timestamp: new Date().toISOString(),
    service,
    event,
    category,
    level,
    outcome,
    requestId: isRequestId(values.requestId) ? values.requestId : undefined,
    operation: allowedValue(operations, values.operation)
      ? values.operation
      : undefined,
    ...operationalFields(category, values),
    ...auditFields(event, category, values),
    ...revisionFields(event, values),
    ...mediaFields(event, values),
  };

  console[level](JSON.stringify(record));
}

// Operational records carry diagnostics only; the values are allowlisted or reduced to safe forms.
function operationalFields(category: string, values: LogFields) {
  const operational = category === "operational";

  return {
    upstreamRequestId:
      operational &&
      values.upstreamRequestId !== values.requestId &&
      isRequestId(values.upstreamRequestId)
        ? values.upstreamRequestId
        : undefined,
    code:
      operational && allowedValue(reasons, values.code)
        ? values.code
        : undefined,
    status:
      operational &&
      typeof values.status === "number" &&
      Number.isInteger(values.status) &&
      values.status >= 100 &&
      values.status <= 599
        ? values.status
        : undefined,
    errorClass: operational ? safeDiagnostic(values.errorClass) : undefined,
    prismaCode: operational ? safeDiagnostic(values.prismaCode) : undefined,
    constraint: operational ? safeDiagnostic(values.constraint) : undefined,
  };
}

function auditFields(
  event: keyof typeof events,
  category: string,
  values: LogFields,
) {
  const audit = category === "audit";

  return {
    actorId: audit && isEntityId(values.actorId) ? values.actorId : undefined,
    targetId:
      audit &&
      (isEntityId(values.targetId) ||
        (event.startsWith("navigation.menu.") &&
          ["initial-header", "initial-footer"].some(
            (id) => id === values.targetId,
          )))
        ? values.targetId
        : undefined,
    role:
      event === "user.role.changed" && isRole(values.role)
        ? values.role
        : undefined,
  };
}

function revisionFields(event: keyof typeof events, values: LogFields) {
  return {
    action:
      event === "revision.transition" &&
      allowedValue(["restore", "publish", "unpublish"], values.action)
        ? values.action
        : undefined,
    revisionId:
      (event === "revision.saved" ||
        (event === "revision.transition" && values.action === "restore")) &&
      isEntityId(values.revisionId)
        ? values.revisionId
        : undefined,
    sourceRevisionId:
      event === "revision.transition" &&
      allowedValue(["publish", "unpublish"], values.action) &&
      isEntityId(values.sourceRevisionId)
        ? values.sourceRevisionId
        : undefined,
  };
}

function mediaFields(event: keyof typeof events, values: LogFields) {
  const variantsFailed = event === "media.variants_generation_failed";

  return {
    resultStatus: variantsFailed
      ? safeDiagnostic(values.resultStatus)
      : undefined,
    failedCount:
      variantsFailed &&
      typeof values.failedCount === "number" &&
      Number.isInteger(values.failedCount) &&
      values.failedCount >= 0 &&
      values.failedCount <= 5
        ? values.failedCount
        : undefined,
  };
}
