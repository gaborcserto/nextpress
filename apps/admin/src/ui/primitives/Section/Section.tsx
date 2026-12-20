"use client";

import { Children, useId } from "react";

import type { SectionProps } from "./Section.types";

export default function Section({
  title,
  desc,
  headerAside,
  children,
  className,
  variant = "soft",
  titleHidden = false,
  bodyPadding = "default",
}: SectionProps) {
  const titleId = useId();
  const plain = variant === "plain";
  // A panel without body content (for example a disabled announcement) keeps only its header.
  const hasBody = Children.toArray(children).length > 0;
  const wrap = plain
    ? "rounded-none bg-transparent border-none shadow-none px-0"
    : "admin-surface";

  return (
    <section
      aria-labelledby={titleId}
      className={[wrap, className].filter(Boolean).join(" ")}
    >
      {titleHidden ? (
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>
      ) : (
        <header
          className={
            plain
              ? "mb-3.5 flex items-center justify-between gap-3"
              : `flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 ${hasBody ? "pb-3 border-b border-(--admin-border-subtle)" : "pb-4"}`
          }
        >
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base leading-snug font-semibold wrap-anywhere"
            >
              {title}
            </h2>
            {desc && (
              <p className="mt-1 text-[13px] leading-relaxed text-(--text-muted)">
                {desc}
              </p>
            )}
          </div>
          {headerAside}
        </header>
      )}
      {hasBody && (
        <div className={plain || bodyPadding === "none" ? "" : "p-4 sm:p-6"}>
          {children}
        </div>
      )}
    </section>
  );
}
