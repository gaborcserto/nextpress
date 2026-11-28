"use client";

import { useId, useState } from "react";
import { FaCopy } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminIconButton, Tooltip } from "@/ui/primitives";
import { showToast } from "@/ui/utils";

export default function DocumentId({ id }: { id: string }) {
  const translate = useTranslations();

  const tooltipId = useId();
  const [tooltipOpen, setTooltipOpen] = useState(false);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(id);
      showToast(translate("content.copySuccess"));
    } catch {
      showToast(translate("content.copyFailure"), "error");
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2 text-xs text-(--text-muted)">
      <span className="min-w-0 flex-1 text-right">
        ID: <span className="break-all font-mono">{id}</span>
      </span>
      <Tooltip
        id={tooltipId}
        content="Copy document ID"
        onOpenChange={setTooltipOpen}
      >
        <AdminIconButton
          icon={FaCopy}
          size="xs"
          variant="ghost"
          aria-label={translate("content.copyDocumentId")}
          aria-describedby={tooltipOpen ? tooltipId : undefined}
          onClick={() => void copyId()}
        />
      </Tooltip>
    </div>
  );
}
