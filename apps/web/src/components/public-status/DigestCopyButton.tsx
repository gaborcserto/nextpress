"use client";

import { useState } from "react";

import { UiText } from "@/lib/i18n/client";

/**
 * Copies the Next.js error digest, which is the reference ID support can look up. A refused
 * clipboard write leaves the label unchanged instead of surfacing an error to the visitor.
 */
export function DigestCopyButton({
  digest,
  className,
}: {
  digest: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyDigest() {
    try {
      await navigator.clipboard.writeText(digest);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button className={className} type="button" onClick={copyDigest}>
      <UiText id={copied ? "errors.copiedReference" : "errors.copyReference"} />
    </button>
  );
}
