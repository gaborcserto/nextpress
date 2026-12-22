import { useSyncExternalStore } from "react";

const subscribeToNothing = () => () => {};

/**
 * False for server-rendered markup and during hydration, true once React has attached its
 * handlers. Controls use it to stay disabled until they can respond, so a click is never
 * dropped silently in that window.
 */
export function useInteractionReady() {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}
