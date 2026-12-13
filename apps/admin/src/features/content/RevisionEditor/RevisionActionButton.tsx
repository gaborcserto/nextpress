import { useState } from "react";
import { FaEye, FaUndo } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminIconButton, Tooltip } from "@/ui/primitives";

import type {
  RevisionRecord,
  SavedRevisionAction,
} from "./RevisionEditor.types";

export function RevisionActionButton({
  revision,
  action,
  disabled,
  onAction,
}: {
  revision: RevisionRecord;
  action: SavedRevisionAction;
  disabled: boolean;
  onAction: (action: SavedRevisionAction, revisionId: string) => void;
}) {
  const translate = useTranslations("revisions");
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const tooltipId = `revision-${action}-${revision.id}`;
  const label = translate(
    action === "preview" ? "previewAction" : "restoreAction",
  );

  return (
    <Tooltip id={tooltipId} content={label} onOpenChange={setTooltipOpen}>
      <AdminIconButton
        aria-label={translate("versionAction", {
          action: label,
          version: revision.workingVersion,
        })}
        aria-describedby={tooltipOpen ? tooltipId : undefined}
        icon={action === "preview" ? FaEye : FaUndo}
        size="sm"
        variant={action === "preview" ? "soft" : "outline"}
        color={action === "preview" ? "primary" : "neutral"}
        disabled={disabled}
        onClick={() => onAction(action, revision.id)}
      />
    </Tooltip>
  );
}
