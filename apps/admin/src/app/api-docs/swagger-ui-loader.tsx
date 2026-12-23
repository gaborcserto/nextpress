"use client";

import Script from "next/script";

export default function SwaggerUiLoader({
  nonce,
}: {
  nonce: string | undefined;
}) {
  return (
    <Script
      src="/api-docs/swagger-ui-bundle.js"
      strategy="afterInteractive"
      nonce={nonce}
      onReady={mountSwaggerUi}
    />
  );
}

// The bundle is ready; styles load first so the rendered UI is never unstyled.
function mountSwaggerUi() {
  const mount = document.getElementById("swagger-ui");

  if (
    !mount ||
    mount.dataset.swaggerMounted === "true" ||
    mount.dataset.swaggerLoading === "true" ||
    !window.SwaggerUIBundle
  ) {
    return;
  }

  mount.dataset.swaggerLoading = "true";
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = "/api-docs/swagger-ui.css";
  stylesheet.addEventListener("load", () => renderSwaggerUi(mount), {
    once: true,
  });
  stylesheet.addEventListener("error", () => showStylesheetError(mount), {
    once: true,
  });
  document.head.append(stylesheet);
}

function renderSwaggerUi(mount: HTMLElement) {
  mount.dataset.swaggerMounted = "true";
  delete mount.dataset.swaggerLoading;
  document.documentElement.classList.toggle(
    "dark-mode",
    document.documentElement.dataset.theme === "dark",
  );
  window.SwaggerUIBundle?.({
    domNode: mount,
    url: "/api/openapi",
    docExpansion: "list",
    displayRequestDuration: true,
    queryConfigEnabled: false,
    supportedSubmitMethods: ["get", "post", "put", "patch", "delete"],
    validatorUrl: null,
  });
}

function showStylesheetError(mount: HTMLElement) {
  delete mount.dataset.swaggerLoading;
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = "API documentation styles could not be loaded.";
  mount.replaceChildren(message);
}
