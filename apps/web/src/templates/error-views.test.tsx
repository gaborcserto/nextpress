import { describe, expect, it } from "vitest";

import { errorViewsFor } from "./error-views";
import { GenericNotFound } from "./generic/GenericNotFound";
import { GenericServerError } from "./generic/GenericServerError";
import { MagazineNotFound } from "./magazine/MagazineNotFound";
import { MagazineServerError } from "./magazine/MagazineServerError";
import { MinimalNotFound } from "./minimal/MinimalNotFound";
import { MinimalServerError } from "./minimal/MinimalServerError";

describe("error views per template", () => {
  it("gives each template that opts in its own 404 and 500", () => {
    expect(errorViewsFor("magazine")).toEqual({
      NotFound: MagazineNotFound,
      ServerError: MagazineServerError,
    });
    expect(errorViewsFor("minimal")).toEqual({
      NotFound: MinimalNotFound,
      ServerError: MinimalServerError,
    });
  });

  it("falls back to the generic 404 and 500 for an unknown template", () => {
    expect(errorViewsFor("unknown-template")).toEqual({
      NotFound: GenericNotFound,
      ServerError: GenericServerError,
    });
  });

  it("does not treat inherited object keys as templates", () => {
    expect(errorViewsFor("constructor").NotFound).toBe(GenericNotFound);
  });
});
