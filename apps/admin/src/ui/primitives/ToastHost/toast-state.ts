import { type ToastEvent, type ToastPosition } from "@/ui/utils";

import { type ActiveToast } from "./ToastHost.types";

type ShowEvent = Extract<ToastEvent, { kind: "show" }>;

/** A show event updates the toast with the same id, or adds one unless an identical toast is already visible. */
export function applyShowEvent(
  current: ActiveToast[],
  event: ShowEvent,
  placement: ToastPosition,
): ActiveToast[] {
  const position = event.position ?? placement;

  if (current.some((toast) => toast.id === event.id)) {
    return current.map((toast) =>
      toast.id === event.id
        ? {
            ...toast,
            msg: event.msg,
            desc: event.desc,
            type: event.type,
            timeout: event.timeout,
            position,
            isIn: true,
          }
        : toast,
    );
  }

  const duplicate = current.some(
    (toast) =>
      toast.isIn &&
      toast.msg === event.msg &&
      toast.desc === event.desc &&
      toast.type === event.type,
  );

  if (duplicate) {
    return current;
  }

  return [
    ...current,
    {
      id: event.id,
      msg: event.msg,
      desc: event.desc,
      type: event.type,
      position,
      timeout: event.timeout,
      isIn: true,
    },
  ];
}

/** Marks a toast as leaving; it stays rendered until its exit transition finishes. */
export function markExiting(current: ActiveToast[], id: number) {
  return current.map((toast) =>
    toast.id === id ? { ...toast, isIn: false } : toast,
  );
}

export function removeToast(current: ActiveToast[], id: number) {
  return current.filter((toast) => toast.id !== id);
}

export function groupByPosition(toasts: ActiveToast[]) {
  const groups: Record<ToastPosition, ActiveToast[]> = {
    "top-start": [],
    "top-center": [],
    "top-end": [],
    "bottom-start": [],
    "bottom-center": [],
    "bottom-end": [],
  };
  toasts.forEach((toast) => groups[toast.position].push(toast));

  return groups;
}
