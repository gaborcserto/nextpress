import { useCallback, useEffect, useRef, useState } from "react";

type CheckState = "loading" | "available" | "unavailable";

// Calls the liveness endpoint and times it; anything but an ok status counts as unavailable.
async function fetchHealth(signal: AbortSignal) {
  const startedAt = performance.now();
  const response = await fetch("/api/health", { cache: "no-store", signal });
  const body: unknown = await response.json();

  if (
    !response.ok ||
    typeof body !== "object" ||
    body === null ||
    !("status" in body) ||
    body.status !== "ok"
  ) {
    throw new Error("Health check returned an unexpected response.");
  }

  return {
    elapsed: Math.round(performance.now() - startedAt),
    checkedAt: Date.now(),
  };
}

// Checks on mount and on demand; a newer check aborts an older one.
export function useHealthCheck() {
  const [state, setState] = useState<CheckState>("loading");
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [lastSuccessfulCheck, setLastSuccessfulCheck] = useState<number | null>(
    null,
  );
  const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);

  const checkHealth = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;

    return fetchHealth(controller.signal)
      .then(({ elapsed, checkedAt }) => {
        if (!controller.signal.aborted) {
          setResponseTime(elapsed);
          setLastSuccessfulCheck(checkedAt);
          setState("available");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState("unavailable");
          setError(true);
        }
      });
  }, []);

  useEffect(() => {
    void checkHealth();

    return () => request.current?.abort();
  }, [checkHealth]);

  const refreshHealth = () => {
    setState("loading");
    setError(false);
    setResponseTime(null);
    void checkHealth();
  };

  return { state, responseTime, lastSuccessfulCheck, error, refreshHealth };
}

export type HealthCheckState = ReturnType<typeof useHealthCheck>;
