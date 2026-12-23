import { useEffect, useState } from "react";

/** Browsers cap a timer at about 24.8 days; longer waits are re-armed when they fire early. */
const MAX_TIMER_MS = 2_147_483_647;

/**
 * Scheduled release state for the publication picker. The schedule stays "future" only until its
 * time passes, so the schedule action disables itself on time without a reload.
 */
export function usePrivateSchedule(initial: string | null) {
  const [scheduledFor, setScheduledFor] = useState<string | null>(initial);
  const [validSchedule, setValidSchedule] = useState(true);
  const scheduledTime = Date.parse(scheduledFor ?? "");
  const [scheduleIsFuture, setScheduleIsFuture] = useState(
    () => scheduledTime > Date.now(),
  );

  useEffect(() => {
    if (!scheduleIsFuture) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;

    function waitForExpiry() {
      const remaining = scheduledTime - Date.now();
      timer = setTimeout(
        () => {
          if (Date.now() < scheduledTime) {
            waitForExpiry();
          } else {
            setScheduleIsFuture(false);
          }
        },
        Math.max(0, Math.min(remaining, MAX_TIMER_MS)),
      );
    }

    waitForExpiry();

    return () => clearTimeout(timer);
  }, [scheduledTime, scheduleIsFuture]);

  const changeSchedule = (value: string | null) => {
    setScheduledFor(value);
    setScheduleIsFuture(Date.parse(value ?? "") > Date.now());
  };

  return {
    scheduledFor,
    scheduledTime,
    validSchedule,
    setValidSchedule,
    scheduleIsFuture,
    setScheduleIsFuture,
    changeSchedule,
  };
}

export type PrivateSchedule = ReturnType<typeof usePrivateSchedule>;
