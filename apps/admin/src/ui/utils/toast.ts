export type ToastType =
  | "success"
  | "error"
  | "warning"
  | "info"
  | "attention"
  | "loading";

export const TOAST_POSITIONS = [
  "top-start",
  "top-center",
  "top-end",
  "bottom-start",
  "bottom-center",
  "bottom-end",
] as const;

export type ToastPosition = (typeof TOAST_POSITIONS)[number];

export type ToastOptions = {
  desc?: string;
  timeout?: number;
  duration?: number;
  position?: ToastPosition;
};

export type ToastHandle = (() => void) &
  ((msg: string, type?: ToastType, opts?: ToastOptions) => void);

// Internal event theme for the ToastHost
type ToastShowEvent = {
  kind: "show";
  id: number;
  msg: string;
  desc?: string;
  type: ToastType;
  position?: ToastPosition;
  timeout: number;
};

type ToastHideEvent = {
  kind: "hide";
  id: number;
};

export type ToastEvent = ToastShowEvent | ToastHideEvent;

type Listener = (event: ToastEvent) => void;

const listeners = new Set<Listener>();
let nextId = 1;

/**
 * ToastHost subscribes to events using this.
 */
export function _subscribeToast(listener: Listener) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

/**
 * Public API used everywhere in your code.
 *
 * Example:
 * showToast("Save failed", "error", { desc: "Something went wrong" })
 */
export function showToast(
  msg: string,
  type: ToastType = "success",
  opts: ToastOptions = {},
): ToastHandle {
  if (typeof window === "undefined") {
    return () => {};
  }

  const { desc, position } = opts;
  const timeout =
    opts.duration ??
    opts.timeout ??
    (type === "error" ? 8000 : type === "loading" ? 0 : 4000);

  const id = nextId++;
  const event: ToastShowEvent = {
    kind: "show",
    id,
    msg,
    desc,
    type,
    position,
    timeout,
  };

  listeners.forEach((l) => l(event));

  return (
    nextMsg?: string,
    nextType: ToastType = type,
    nextOpts: ToastOptions = {},
  ) => {
    if (nextMsg === undefined) {
      const hideEvent: ToastHideEvent = { kind: "hide", id };
      listeners.forEach((l) => l(hideEvent));

      return;
    }

    const updated: ToastShowEvent = {
      kind: "show",
      id,
      msg: nextMsg,
      desc: nextOpts.desc,
      type: nextType,
      position: nextOpts.position ?? position,
      timeout:
        nextOpts.duration ??
        nextOpts.timeout ??
        (nextType === "error" ? 8000 : nextType === "loading" ? 0 : 4000),
    };
    listeners.forEach((l) => l(updated));
  };
}
