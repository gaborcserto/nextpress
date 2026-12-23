import dropdownStyles from "@/components/public-ui/PublicDropdown.module.css";
import { createTranslations } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";

import { MenuDisclosure } from "./MenuDisclosure";
import { NavigationLink } from "./NavigationLink";

import type { PublicMenuItem } from "@nextpress/shared/api-contracts";

type MenuText = ReturnType<typeof createTranslations<"navigation">>;

export async function MenuTree({
  items,
  dropdown = false,
}: {
  items: PublicMenuItem[];
  dropdown?: boolean;
}) {
  const locale = await getLocale();
  const text = createTranslations(locale, "navigation");
  const branches = new Map<number | null, number[]>();

  items.forEach(({ parent }, index) => {
    const siblings = branches.get(parent) ?? [];
    siblings.push(index);
    branches.set(parent, siblings);
  });

  return (
    <MenuBranch
      items={items}
      branches={branches}
      parent={null}
      dropdown={dropdown}
      text={text}
    />
  );
}

// The menu's own title, with the home and posts entries named by their translations.
function menuItemTitle(item: PublicMenuItem, text: MenuText) {
  if (item.label === item.href && item.href === "/") {
    return text("home");
  }

  return item.label === item.href && item.href === "/posts"
    ? text("posts")
    : item.label;
}

function MenuBranch({
  items,
  branches,
  parent,
  dropdown,
  text,
}: {
  items: PublicMenuItem[];
  branches: Map<number | null, number[]>;
  parent: number | null;
  dropdown: boolean;
  text: MenuText;
}) {
  const dropdownItems = dropdown && parent !== null;

  return (
    <ul
      className={dropdown && parent !== null ? dropdownStyles.panel : undefined}
    >
      {branches.get(parent)?.map((index) => {
        const item = items[index];

        if (!item) {
          return null;
        }

        const title = menuItemTitle(item, text);
        const nested = branches.has(index);

        return (
          <li key={index}>
            <MenuItemLink
              item={item}
              title={title}
              nested={nested}
              dropdownItems={dropdownItems}
            />
            {nested && (
              <MenuDisclosure
                label={text("openSubmenu", { label: title })}
                title={item.href ? null : title}
                showChevron={Boolean(item.href)}
              >
                <MenuBranch
                  items={items}
                  branches={branches}
                  parent={index}
                  dropdown={dropdown}
                  text={text}
                />
              </MenuDisclosure>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// An internal path navigates in the app; an external address is a plain anchor; an item with
// no address is a label, unless it holds a submenu (the disclosure then carries the label).
function MenuItemLink({
  item,
  title,
  nested,
  dropdownItems,
}: {
  item: PublicMenuItem;
  title: string;
  nested: boolean;
  dropdownItems: boolean;
}) {
  const { href, newTab } = item;
  const className = dropdownItems ? dropdownStyles.item : undefined;

  if (href?.startsWith("/")) {
    return (
      <NavigationLink href={href} newTab={newTab} className={className}>
        {title}
      </NavigationLink>
    );
  }

  if (href) {
    return (
      <a
        className={className}
        href={href}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noopener noreferrer" : undefined}
      >
        {title}
      </a>
    );
  }

  return !nested && <span>{title}</span>;
}
