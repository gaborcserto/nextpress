import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";

import { MediaDetails } from "./MediaDetails";

const { useSWR } = vi.hoisted(() => ({ useSWR: vi.fn() }));
vi.mock("swr", () => ({ default: useSWR }));

function renderDetails() {
  return render(
    <AdminLocaleProvider locale="en">
      <MediaDetails
        id="5a70dd54-c023-405c-9c53-9e97546dd820"
        onClose={vi.fn()}
        onChange={vi.fn()}
        onDelete={vi.fn()}
      />
    </AdminLocaleProvider>,
  );
}

beforeEach(() => {
  useSWR.mockReset();
});

describe("MediaDetails loading and retry", () => {
  it("shows loading, then exposes a retry action without automatic retries", () => {
    const mutate = vi.fn();
    let result: Record<string, unknown> = {
      isLoading: true,
      isValidating: true,
    };
    useSWR.mockImplementation(() => result);

    const view = renderDetails();

    expect(screen.getByRole("status")).toHaveTextContent("Loading media");
    expect(useSWR).toHaveBeenCalledWith(
      "/api/media/5a70dd54-c023-405c-9c53-9e97546dd820/metadata",
      expect.any(Function),
      expect.objectContaining({
        shouldRetryOnError: false,
        revalidateOnFocus: false,
      }),
    );

    result = {
      error: new Error("Request failed"),
      isValidating: false,
      mutate,
    };
    view.rerender(
      <AdminLocaleProvider locale="en">
        <MediaDetails
          id="5a70dd54-c023-405c-9c53-9e97546dd820"
          onClose={vi.fn()}
          onChange={vi.fn()}
          onDelete={vi.fn()}
        />
      </AdminLocaleProvider>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Unable to load media");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    expect(mutate).toHaveBeenCalledOnce();

    result = { error: new Error("Request failed"), isValidating: true, mutate };
    view.rerender(
      <AdminLocaleProvider locale="en">
        <MediaDetails
          id="5a70dd54-c023-405c-9c53-9e97546dd820"
          onClose={vi.fn()}
          onChange={vi.fn()}
          onDelete={vi.fn()}
        />
      </AdminLocaleProvider>,
    );

    expect(screen.getByRole("button", { name: "Retrying…" })).toBeDisabled();
  });
});
