import { FaPlus, FaUpload } from "react-icons/fa";

import { LinkButton } from "@/ui/primitives";

import type { DashboardText } from "./dashboard-text";

// The new-content shortcuts shown in the page header to people who can edit.
export function DashboardActions({ translate }: { translate: DashboardText }) {
  return (
    <>
      <LinkButton href="/admin/posts/new" color="primary">
        <FaPlus aria-hidden="true" />
        {translate("newPost")}
      </LinkButton>
      <LinkButton href="/admin/pages/new" variant="outline">
        <FaPlus aria-hidden="true" />
        {translate("newPage")}
      </LinkButton>
      <LinkButton href="/admin/media" variant="outline">
        <FaUpload aria-hidden="true" />
        {translate("uploadMedia")}
      </LinkButton>
    </>
  );
}
