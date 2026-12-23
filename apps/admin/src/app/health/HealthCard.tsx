import type { ReactNode } from "react";
import type { IconType } from "react-icons";

type HealthCardProps = {
  icon: IconType;
  title: string;
  children: ReactNode;
  hint?: string;
};

// One metric card: a labelled heading, the measured value, and an optional note on how it was obtained.
export function HealthCard({
  icon: Icon,
  title,
  children,
  hint,
}: HealthCardProps) {
  return (
    <article className="admin-surface grid content-start gap-4 p-4 sm:p-6">
      <div className="flex items-center gap-3 text-(--text-muted)">
        <Icon aria-hidden="true" />
        <h2 className="font-medium">{title}</h2>
      </div>
      {children}
      {hint && <p className="text-sm text-(--text-muted)">{hint}</p>}
    </article>
  );
}
