"use client";

import { DEFAULT_APPEARANCE, type WebsiteTemplateId } from "@nextpress/shared";
import { createContext, useContext } from "react";

import type { ReactNode } from "react";

/*
 * The root layout already resolves the active template on the server. Client error boundaries
 * render inside that layout, so they read the template from here instead of the document.
 */
const WebsiteTemplateContext = createContext<WebsiteTemplateId>(
  DEFAULT_APPEARANCE.websiteTemplate,
);

export function WebsiteTemplateProvider({
  template,
  children,
}: {
  template: WebsiteTemplateId;
  children: ReactNode;
}) {
  return (
    <WebsiteTemplateContext.Provider value={template}>
      {children}
    </WebsiteTemplateContext.Provider>
  );
}

export function useWebsiteTemplate() {
  return useContext(WebsiteTemplateContext);
}
