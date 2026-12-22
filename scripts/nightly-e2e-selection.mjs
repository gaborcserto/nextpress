const scheduledCoverage = new Set(["functional", "full"]);

export function shouldRunNightlyE2e({ previousRun, changedGroups }) {
  if (
    !previousRun ||
    previousRun.conclusion !== "success" ||
    !scheduledCoverage.has(previousRun.group)
  ) {
    return true;
  }

  return changedGroups.length > 0;
}
