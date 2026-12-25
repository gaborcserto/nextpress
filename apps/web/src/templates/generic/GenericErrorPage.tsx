"use client";

import { NextPressWordmark } from "@nextpress/shared/brand";
import "@nextpress/shared/brand/brand.css";
import Link from "next/link";
import { useState } from "react";

import styles from "./GenericErrorPage.module.css";

/*
 * Presentational generic error pages. They take their copy and links as props and call no
 * hooks that need a provider, so global-error.tsx can render them when the root layout has failed.
 */

export type GenericNotFoundCopy = {
  label: string;
  title: string;
  text: string;
  frontPage: string;
  footer: string;
};

export type GenericServerErrorCopy = {
  label: string;
  title: string;
  text: string;
  retry: string;
  frontPage: string;
  reference: string;
  copy: string;
  copied: string;
  footer: string;
};

export function GenericNotFoundPage({
  copy,
  homeHref,
}: {
  copy: GenericNotFoundCopy;
  homeHref: string;
}) {
  return (
    <GenericShell footer={copy.footer}>
      <StatusTile code="404" label={copy.label} tone="neutral" />
      <h1 className={styles.title}>{copy.title}</h1>
      <p className={styles.text}>{copy.text}</p>
      <div className={styles.actions}>
        <Link
          className={`${styles.button} ${styles.primary}`}
          href={homeHref}
          prefetch={false}
        >
          {copy.frontPage}
        </Link>
      </div>
    </GenericShell>
  );
}

export function GenericServerErrorPage({
  copy,
  homeHref,
  digest,
  onRetry,
}: {
  copy: GenericServerErrorCopy;
  homeHref: string;
  digest?: string;
  onRetry: () => void;
}) {
  return (
    <GenericShell footer={copy.footer}>
      <StatusTile code="500" label={copy.label} tone="danger" />
      <h1 className={styles.title}>{copy.title}</h1>
      <p className={styles.text}>{copy.text}</p>
      <div className={styles.actions}>
        <button
          className={`${styles.button} ${styles.primary}`}
          type="button"
          onClick={onRetry}
        >
          <svg
            className={styles.icon}
            viewBox="0 0 16 16"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M13.5 8A5.5 5.5 0 1 1 11.9 4.1M13.5 1.5v3h-3" />
          </svg>
          {copy.retry}
        </button>
        <Link
          className={`${styles.button} ${styles.secondary}`}
          href={homeHref}
          prefetch={false}
        >
          {copy.frontPage}
        </Link>
      </div>
      {digest ? <ReferenceLine digest={digest} copy={copy} /> : null}
    </GenericShell>
  );
}

function GenericShell({
  footer,
  children,
}: {
  footer: string;
  children: React.ReactNode;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <section>{children}</section>
        <p className={styles.foot}>
          <span>{footer}</span>
          <NextPressWordmark tone="page" className={styles.wordmark} />
        </p>
      </div>
    </main>
  );
}

function StatusTile({
  code,
  label,
  tone,
}: {
  code: "404" | "500";
  label: string;
  tone: "neutral" | "danger";
}) {
  return (
    <div className={styles.status}>
      <span className={styles.statusCode}>{code}</span>
      <span className={styles.statusLabel}>{label}</span>
      <span
        className={`${styles.statusDot} ${tone === "danger" ? styles.dotDanger : styles.dotNeutral}`}
        aria-hidden="true"
      />
    </div>
  );
}

function ReferenceLine({
  digest,
  copy,
}: {
  digest: string;
  copy: GenericServerErrorCopy;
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
    <p className={styles.reference}>
      <span>
        {copy.reference} <code>{digest}</code>
      </span>
      <button className={styles.copy} type="button" onClick={copyDigest}>
        {copied ? copy.copied : copy.copy}
      </button>
    </p>
  );
}
