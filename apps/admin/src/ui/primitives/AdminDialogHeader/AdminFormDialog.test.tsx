import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { AdminFormDialog } from "./AdminFormDialog";

it("keeps the parent open when a nested dialog is cancelled", () => {
  const onClose = vi.fn();
  const onChildCancel = vi.fn();

  render(
    <AdminFormDialog
      open
      title="Media details"
      pending={false}
      onClose={onClose}
    >
      <dialog open aria-label="Image viewer" onCancel={onChildCancel} />
    </AdminFormDialog>,
  );

  fireEvent(
    screen.getByRole("dialog", { name: "Image viewer" }),
    new Event("cancel", { cancelable: true }),
  );
  expect(onChildCancel).toHaveBeenCalledOnce();
  expect(onClose).not.toHaveBeenCalled();

  fireEvent(
    screen.getByRole("dialog", { name: "Media details" }),
    new Event("cancel", { cancelable: true }),
  );
  expect(onClose).toHaveBeenCalledOnce();
});
