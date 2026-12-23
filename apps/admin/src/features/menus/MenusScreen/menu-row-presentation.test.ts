// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) =>
  readFileSync(new URL(file, import.meta.url), "utf8");
const headerSource = read("./MenuItemHeader.tsx");
const screen = [
  "./menu-row-presentation.ts",
  "./MenuItemRow.tsx",
  "./MenuItemHeader.tsx",
]
  .map(read)
  .join("\n");
const visibilitySource = read("./MenuItemVisibility.tsx");
const styles = readFileSync(
  new URL("./MenusScreen.module.css", import.meta.url),
  "utf8",
);

describe("menu row presentation", () => {
  it("uses publication status alone for collapsed title and border colors", () => {
    expect(screen).toContain('destination?.status === "PUBLISHED"');
    expect(screen).toContain('destination?.status === "DRAFT"');
    expect(screen).not.toContain(
      'destination?.systemPage\n            ? "system"',
    );
    expect(styles).toContain('data-status="published"');
    expect(styles).toContain('data-status="draft"');
    expect(styles).not.toContain('data-status="system"');
  });

  it("places visibility before the chevron and the removal action in a full-width header", () => {
    const row = readFileSync(
      new URL("../../../ui/components/Sortable/Sortable.tsx", import.meta.url),
      "utf8",
    );
    const sharedStyles = readFileSync(
      new URL(
        "../../../ui/components/Sortable/Sortable.module.css",
        import.meta.url,
      ),
      "utf8",
    );
    const dragHandle = row.indexOf("FaGripVertical");
    const title = headerSource.indexOf("styles.menuItemName}");
    const itemKind = headerSource.indexOf("styles.menuItemKind}", title);
    const visibility = headerSource.indexOf("<MenuItemVisibility", itemKind);
    const expansion = row.indexOf("styles.expansionIcon", dragHandle);
    const removal = row.indexOf("{remove}", expansion);

    expect(dragHandle).toBeGreaterThanOrEqual(0);
    expect(title).toBeGreaterThan(-1);
    expect(itemKind).toBeGreaterThan(title);
    expect(visibility).toBeGreaterThan(itemKind);
    expect(visibilitySource).toContain('className="menu-visibility');
    expect(expansion).toBeGreaterThan(dragHandle);
    expect(removal).toBeGreaterThan(expansion);
    expect(styles).toContain("display: flex");
    expect(styles).toContain(
      ".accordionHeader > :global(div:has(> .menu-visibility)) {\n  order: 5",
    );
    expect(sharedStyles).toMatch(/\.expansionIcon \{[^}]*order: 6/);
    expect(sharedStyles).toMatch(/\.remove \{[^}]*order: 7/);
    expect(styles).not.toContain("position: absolute");
  });
});
