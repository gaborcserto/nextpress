import { afterEach, describe, expect, it, vi } from "vitest";

import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { getAdminMessage } from "@/lib/i18n/messages";

import { ApiRequestError, jsonFetcher, jsonResult } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("admin API client", () => {
  it("returns parsed JSON for successful responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ value: 42 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(jsonFetcher<{ value: number }>("/api/value")).resolves.toEqual(
      {
        value: 42,
      },
    );
  });

  it("uses the API error field and preserves the response status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: "You cannot delete this user." }),
          {
            status: 409,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );

    const [, error] = await jsonResult("/api/admin/users/user-1");

    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({
      message: "You cannot delete this user.",
      status: 409,
    });
  });

  it("reports network failures without attempting JSON parsing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    await expect(jsonFetcher("/api/value")).rejects.toThrow("offline");
  });

  it.each([
    ["validation.invalidType", "Az érték típusa érvénytelen."],
    [undefined, "Hiba történt. Kérjük, próbálja újra."],
    ["validation.futureCode", "Hiba történt. Kérjük, próbálja újra."],
  ])(
    "localizes a validation response with issue code %s",
    async (code, expected) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          Response.json(
            {
              error: "Internal diagnostic",
              issues: [{ path: "name", message: "Internal issue", code }],
            },
            { status: 422 },
          ),
        ),
      );

      const [, error] = await jsonResult("/api/admin/users/create");
      const key = apiErrorMessageKey(error, "users.createError");

      expect(getAdminMessage("hu", key)).toBe(expected);
    },
  );
});

it.each([{ items: [] }, { items: "wrong", page: 1 }])(
  "currently accepts incompatible successful JSON: %j",
  async (body) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(jsonFetcher("/api/post")).resolves.toEqual(body);
  },
);

it("returns a JSON parsing error for malformed successful responses", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{")));
  await expect(jsonFetcher("/api/post")).rejects.toBeInstanceOf(SyntaxError);
});
