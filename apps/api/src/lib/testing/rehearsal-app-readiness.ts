import { setTimeout } from "node:timers/promises";

import type { ChildProcess } from "node:child_process";

// A failed connection is expected while the dev server is still starting.
async function probeReadiness(url: string, startup: AbortSignal) {
  try {
    return await fetch(url, {
      signal: AbortSignal.any([startup, AbortSignal.timeout(5_000)]),
    });
  } catch {
    // The dev server may still be listening or compiling its first route.
    return undefined;
  }
}

async function isReadyResponse(response: Response, url: string) {
  await response.body?.cancel();

  if (response.status >= 400 && response.status !== 503) {
    throw new Error(`Readiness returned HTTP ${response.status} for ${url}`);
  }

  return response.ok;
}

export async function waitForRehearsalApp(
  child: ChildProcess,
  url: string,
  cancellation?: AbortSignal,
) {
  const stopped = new AbortController();
  const deadline = AbortSignal.timeout(90_000);
  const startup = AbortSignal.any(
    cancellation
      ? [stopped.signal, deadline, cancellation]
      : [stopped.signal, deadline],
  );
  let lastStatus: number | undefined;

  function onSpawnError(error: NodeJS.ErrnoException) {
    stopped.abort(
      new Error(`Could not start ${url}: ${error.code ?? error.name}`),
    );
  }

  function onExit(code: number | null, signal: NodeJS.Signals | null) {
    stopped.abort(
      new Error(
        `Application for ${url} exited before readiness (${signal ?? `code ${code}`})`,
      ),
    );
  }

  child.on("error", onSpawnError);
  child.once("exit", onExit);

  try {
    if (child.exitCode !== null || child.signalCode !== null) {
      onExit(child.exitCode, child.signalCode);
    }

    while (!startup.aborted) {
      const response = await probeReadiness(url, startup);

      if (response) {
        lastStatus = response.status;
      }

      if (
        response &&
        (await isReadyResponse(response, url)) &&
        !startup.aborted
      ) {
        return;
      }

      // Exit and deadline both interrupt polling, including the sleep between probes.
      await setTimeout(250, undefined, { signal: startup }).catch(() => {});
    }

    if (stopped.signal.aborted || cancellation?.aborted) {
      throw startup.reason;
    }

    throw new Error(
      `Readiness timed out for ${url} (last HTTP status: ${lastStatus ?? "none"})`,
    );
  } finally {
    child.off("error", onSpawnError);
    child.off("exit", onExit);
  }
}
