"use client";

import {
  embedFrameSource,
  embedPresentation,
  embedProviderName,
  type EmbedAlignment,
  type EmbedPresentation,
  type EmbedReference,
} from "@nextpress/shared/embeds";
import { useState } from "react";

import { useTranslations } from "@/lib/i18n/client";

import styles from "./EmbedBlock.module.css";

// Frames may run the provider's player and open its links, but never navigate this page or reach
// the parent. Provider origins are allowed in the Content Security Policy frame-src directive.
const frameSandbox =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation";

const layoutClass: Record<EmbedPresentation["type"], string> = {
  link: "",
  landscape: styles.landscape,
  portrait: styles.portrait,
  fixed: styles.fixed,
};

/**
 * A third-party embed. The provider is contacted only after the reader asks for it, so the page
 * renders the same markup on the server and in the browser and makes no provider requests before
 * a click. The frame is sized by its presentation, never by provider-reported dimensions.
 */
export function EmbedBlock({
  embed,
  align,
}: {
  embed: EmbedReference;
  align?: EmbedAlignment;
}) {
  const translate = useTranslations("embed");
  const [loaded, setLoaded] = useState(false);
  const provider = embedProviderName(embed.provider);
  const kind = translate(`kind.${embed.kind}`);
  const presentation = embedPresentation(embed);
  const frame = embedFrameSource(embed);
  const openLink = (
    <a
      className={styles.openLink}
      href={embed.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {translate("openOriginal", { provider })}
    </a>
  );

  if (!frame || presentation.type === "link") {
    return (
      <div className={styles.fallback} data-provider={embed.provider}>
        <p className={styles.notice}>{translate("linkNotice", { provider })}</p>
        {openLink}
      </div>
    );
  }

  const narrowable =
    presentation.type === "fixed" && presentation.minWidthPx !== undefined;

  return (
    <div
      className={[
        styles.embed,
        layoutClass[presentation.type],
        narrowable ? styles.narrowable : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-provider={embed.provider}
      data-align={align}
      data-min-width={
        presentation.type === "fixed" ? presentation.minWidthPx : undefined
      }
      style={
        presentation.type === "fixed"
          ? { blockSize: `${presentation.heightPx}px` }
          : undefined
      }
    >
      {loaded ? (
        <iframe
          className={styles.frame}
          src={frame}
          title={translate("frameTitle", { provider, kind })}
          sandbox={frameSandbox}
          allow="fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <div className={styles.placeholder}>
          <p className={styles.loadNotice}>
            {translate("loadNotice", { provider })}
          </p>
          <button
            type="button"
            className={styles.loadAction}
            onClick={() => setLoaded(true)}
          >
            {translate("loadAction", { provider })}
          </button>
          {openLink}
        </div>
      )}
      <p role="status" className={styles.srOnly}>
        {loaded ? translate("loaded", { provider }) : ""}
      </p>
    </div>
  );
}
