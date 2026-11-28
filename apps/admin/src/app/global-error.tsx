"use client";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";
import { adminSkinId } from "@/lib/skin";

import AdminError from "./error";
import "./globals.css";

export default function GlobalError(props: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="en" data-skin={adminSkinId} data-theme="light">
      <body>
        <AdminLocaleProvider locale="en">
          <AdminError {...props} />
        </AdminLocaleProvider>
      </body>
    </html>
  );
}
