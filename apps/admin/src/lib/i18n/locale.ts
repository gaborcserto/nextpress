import type { AdminLocale } from "./messages";

export function resolveAdminLocale(
  preference: unknown,
  languages: string,
): AdminLocale {
  if (preference === "en" || preference === "hu") {
    return preference;
  }

  const preferredLanguage = languages
    .split(",")
    .map((entry) => {
      const [tag, ...parameters] = entry.trim().split(";");
      const quality = parameters.find((parameter) =>
        parameter.trim().startsWith("q="),
      );

      return {
        language: tag.toLowerCase().split("-")[0],
        quality: quality ? Number(quality.trim().slice(2)) : 1,
      };
    })
    .filter(
      ({ language, quality }) =>
        (language === "en" || language === "hu") && quality > 0 && quality <= 1,
    )
    .sort((a, b) => b.quality - a.quality)[0]?.language;

  return preferredLanguage === "hu" ? "hu" : "en";
}
