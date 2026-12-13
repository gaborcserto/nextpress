// @vitest-environment node
import tailwind from "@tailwindcss/postcss";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { beforeAll, describe, expect, it } from "vitest";

const stylesheetPath = fileURLToPath(new URL("./globals.css", import.meta.url));
const adminRoot = fileURLToPath(new URL("../..", import.meta.url));

async function compileGlobalStylesheet() {
  const source = await readFile(stylesheetPath, "utf8");

  const result = await postcss([tailwind({ base: adminRoot })]).process(
    source,
    { from: stylesheetPath },
  );

  return postcss.parse(result.css);
}

function selectorsWhere(
  stylesheet: postcss.Root,
  matches: (rule: postcss.Rule) => boolean,
) {
  const selectors: string[] = [];

  stylesheet.walkRules((rule) => {
    if (matches(rule)) {
      selectors.push(rule.selector);
    }
  });

  return selectors;
}

describe("Admin global stylesheet", () => {
  let stylesheet: postcss.Root;

  beforeAll(async () => {
    stylesheet = await compileGlobalStylesheet();
  }, 30_000);

  it("omits retired plugin selectors and emits the owned controls", () => {
    for (const component of [
      "tooltip",
      "tab",
      "badge",
      "menu",
      "modal",
      "btn",
      "loading-spinner",
    ]) {
      const componentSelector = new RegExp(`^\\.${component}\\b`);

      expect(
        selectorsWhere(stylesheet, (rule) =>
          componentSelector.test(rule.selector),
        ),
        component,
      ).toEqual([]);
    }

    for (const selector of [
      ".admin-button",
      ".admin-spinner",
      ".admin-toggle",
    ]) {
      expect(
        selectorsWhere(stylesheet, (rule) => rule.selector === selector),
        selector,
      ).not.toEqual([]);
    }
  });

  it("keeps image data URLs out of the compiled stylesheet", () => {
    expect(
      selectorsWhere(stylesheet, (rule) =>
        /url\(\s*["']?data:/i.test(rule.toString()),
      ),
    ).toEqual([]);
  });
});
