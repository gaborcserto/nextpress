import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";

import PageTypeField from "./PageTypeField";

it("never offers the Homepage type for an ordinary page", () => {
  render(
    <PageTypeField
      id="page-type"
      value="STANDARD"
      onChange={() => undefined}
    />,
  );

  const selector = screen.getByRole("combobox");

  expect(
    within(selector).queryByRole("option", { name: /Homepage/ }),
  ).toBeNull();
  expect(
    within(selector).getByRole("option", { name: "Standard Page" }),
  ).toBeVisible();
  expect(screen.getByText("Picks the template for this page")).toBeVisible();
});

it("shows the Homepage type only on the saved Homepage itself", () => {
  render(
    <PageTypeField
      id="page-type"
      pageId="existing-home"
      value="HOME"
      onChange={() => undefined}
    />,
  );

  const selector = screen.getByRole("combobox");

  expect(selector).toHaveValue("HOME");
  expect(
    within(selector).getByRole("option", {
      name: "Homepage — default landing page",
    }),
  ).toBeEnabled();
});
