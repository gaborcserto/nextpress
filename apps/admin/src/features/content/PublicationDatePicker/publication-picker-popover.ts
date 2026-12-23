import { useEffect, useRef, useState } from "react";

import { clockValue, parseClock, parseTime } from "./publication-date-format";
import { isNarrowScreen } from "./publication-picker-shared";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";

import type { PickerMode } from "./publication-date-format";
import type { PickerCalendarView } from "./publication-picker-calendar";
import type { LocalParts } from "./publication-picker-shared";

function closeDialog(dialog: HTMLDialogElement | null) {
  if (dialog?.matches(":popover-open")) {
    dialog.hidePopover();
  } else {
    dialog?.close();
  }
}

/** Popover placement, the open flag and closing, including closing on a pointer press outside the picker. */
export function usePickerPopover() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<PickerMode>(null);

  function closePopover(restoreFocus = true) {
    closeDialog(dialogRef.current);
    setMode(null);

    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  useEffect(() => {
    if (mode !== "calendar") {
      return;
    }

    function handleOutsidePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !fieldRef.current?.contains(event.target) &&
        !dialogRef.current?.contains(event.target)
      ) {
        closeDialog(dialogRef.current);
        setMode(null);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [mode]);

  return { dialogRef, triggerRef, fieldRef, mode, setMode, closePopover };
}

export type PickerPopoverState = ReturnType<typeof usePickerPopover>;

/** Places the open dialog beside its trigger, or over the viewport when there is no room, then focuses the selected day. */
function positionPopover({
  dialog,
  trigger,
  mobile,
  selected,
  dayRefs,
}: {
  dialog: HTMLDialogElement;
  trigger: HTMLButtonElement;
  mobile: boolean;
  selected: string | undefined;
  dayRefs: Map<string, HTMLButtonElement>;
}) {
  const triggerRect = trigger.getBoundingClientRect();
  const dialogRect = dialog.getBoundingClientRect();
  const gap = 8;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const width = Math.min(dialogRect.width, viewportWidth - gap * 2);
  const below = viewportHeight - triggerRect.bottom - gap;
  const above = triggerRect.top - gap;
  const openBelow = below >= Math.min(dialogRect.height, 420) || below >= above;
  const besideTrigger = openBelow ? below : above;
  const overlayTrigger = mobile || besideTrigger < 160;
  const availableHeight = overlayTrigger
    ? viewportHeight - gap * 2
    : besideTrigger;

  const left = Math.min(
    Math.max(gap, triggerRect.right - width),
    viewportWidth - width - gap,
  );
  const top = openBelow
    ? triggerRect.bottom + gap
    : Math.max(
        gap,
        triggerRect.top - Math.min(dialogRect.height, availableHeight) - gap,
      );

  dialog.style.left = `${left}px`;
  dialog.style.top = `${overlayTrigger ? gap : top}px`;
  dialog.style.maxHeight = `${availableHeight}px`;

  if (selected) {
    dayRefs.get(selected)?.focus();
  }
}

/** Opens the calendar dialog on the selected day and time, modal on narrow screens, popover otherwise. */
export function openPickerPopover({
  popover,
  calendar,
  setDraftTime,
  parts,
  todayParts,
  timeText,
  locale,
  timeFormat,
}: {
  popover: PickerPopoverState;
  calendar: PickerCalendarView;
  setDraftTime: (value: string) => void;
  parts: LocalParts;
  todayParts: LocalParts;
  timeText: string;
  locale: string;
  timeFormat: SiteDateTime["timeFormat"];
}) {
  const dialog = popover.dialogRef.current;
  const trigger = popover.triggerRef.current;

  if (!dialog || !trigger) {
    return;
  }

  const selected = parts?.dateKey || todayParts?.dateKey;
  calendar.setCursor(parts?.date ?? todayParts?.date ?? new Date());
  popover.setMode("calendar");
  calendar.setView("day");
  calendar.setViewHistory([]);

  const selectedTime = parseTime(timeText, locale, timeFormat) ??
    parseClock(parts?.time ?? "") ?? { hours: 0, minutes: 0 };
  setDraftTime(clockValue(selectedTime));

  const mobile = isNarrowScreen();

  if (mobile) {
    dialog.showModal();
  } else {
    dialog.showPopover();
  }

  requestAnimationFrame(() =>
    positionPopover({
      dialog,
      trigger,
      mobile,
      selected,
      dayRefs: calendar.dayRefs.current,
    }),
  );
}
