import { describe, expect, it } from "vitest";

import { createAdminTranslations } from "@/lib/i18n/messages";

import { formatUserCount } from "./user-count";

describe("formatUserCount", () => {
  it("uses the singular for exactly one account and the plural for zero and several in English", () => {
    const translate = createAdminTranslations("en");

    expect(formatUserCount("en", translate, 1)).toBe("1 user");
    expect(formatUserCount("en", translate, 0)).toBe("0 users");
    expect(formatUserCount("en", translate, 2)).toBe("2 users");
  });

  it("keeps the Hungarian form for every count, since Hungarian has no separate singular for users", () => {
    const translate = createAdminTranslations("hu");

    expect(formatUserCount("hu", translate, 1)).toBe("1 felhasználó");
    expect(formatUserCount("hu", translate, 0)).toBe("0 felhasználó");
    expect(formatUserCount("hu", translate, 2)).toBe("2 felhasználó");
  });
});
