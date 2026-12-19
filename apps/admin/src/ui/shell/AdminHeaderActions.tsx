"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * CSS cannot tell whether the actions group wrapped below the title, so the
 * group reports that state on its own element. The compact layout (counters
 * left, primary action right, on their own row) depends on it.
 */
export function AdminHeaderActions({ children }: { children: ReactNode }) {
  const actionsRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const actions = actionsRef.current;
    const heading = actions?.previousElementSibling;

    if (!actions || !heading) {
      return;
    }

    const updateWrapState = () => {
      const headingBounds = heading.getBoundingClientRect();
      const actionsBounds = actions.getBoundingClientRect();
      const wrapped = actionsBounds.top >= headingBounds.bottom - 1;

      actions.dataset.wrapped = String(wrapped);
    };

    // Observe the siblings rather than the header: a header height change is a
    // consequence of wrapping, and observing it adds loop-warning churn.
    const observer = new ResizeObserver(updateWrapState);
    observer.observe(actions);
    observer.observe(heading);
    updateWrapState();

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={actionsRef} className="admin-page-actions">
      {children}
    </div>
  );
}
