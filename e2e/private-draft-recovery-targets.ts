// Fixed records for the private draft recovery cases. The owner-side runtime fixtures create them
// before the browser run, because the restricted runtime role cannot insert Page rows.
export const recoveryTargets = [
  {
    id: "e2e-private-recovery-post",
    kind: "post",
    type: "POST",
    slug: "e2e-private-recovery-post",
    title: "Recovery post target",
  },
  {
    id: "e2e-private-recovery-page",
    kind: "page",
    type: "PAGE",
    slug: "e2e-private-recovery-page",
    title: "Recovery page target",
  },
] as const;

export type RecoveryTargetKind = (typeof recoveryTargets)[number]["kind"];

export function recoveryTargetFor(kind: RecoveryTargetKind) {
  const target = recoveryTargets.find((candidate) => candidate.kind === kind);

  if (!target) {
    throw new Error(`No recovery target is defined for ${kind}`);
  }

  return target;
}
