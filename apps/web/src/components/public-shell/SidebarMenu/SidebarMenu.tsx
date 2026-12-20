import { LocaleLink as Link } from "@/lib/i18n/client";

import type { PublicMenuItem } from "@nextpress/shared/api-contracts";

/**
 * Flat sidebar list for the client-safe home view. Nested sidebar items are not repeated
 * here, which keeps the sidebar readable and avoids a dropdown per item.
 */
export function SidebarMenu({ items }: { items: PublicMenuItem[] }) {
  const entries = items.filter((item) => item.parent === null && item.href);

  if (entries.length === 0) {
    return null;
  }

  return (
    <ul>
      {entries.map((item, index) =>
        item.href?.startsWith("/") ? (
          <li key={`${item.href}-${index}`}>
            <Link href={item.href} target={item.newTab ? "_blank" : undefined}>
              {item.label}
            </Link>
          </li>
        ) : (
          <li key={`${item.href}-${index}`}>
            <a
              href={item.href ?? undefined}
              target={item.newTab ? "_blank" : undefined}
              rel={item.newTab ? "noopener noreferrer" : undefined}
            >
              {item.label}
            </a>
          </li>
        ),
      )}
    </ul>
  );
}
