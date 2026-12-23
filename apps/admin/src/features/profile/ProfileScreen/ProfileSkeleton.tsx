import { Box } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

// Placeholder shown while the session loads, so the layout does not jump when it arrives.
export function ProfileSkeleton({ translate }: { translate: AdminTranslate }) {
  return (
    <Box bare>
      <div
        className="p-6 animate-pulse space-y-3"
        role="status"
        aria-label={translate("profile.loading")}
      >
        <div className="h-8 w-2/3 bg-(--surface-recessed) rounded" />
        <div className="h-40 bg-(--surface-recessed) rounded" />
      </div>
    </Box>
  );
}
