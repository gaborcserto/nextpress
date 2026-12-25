/**
 * XML 1.0 admits only the characters below. Anything else is dropped, and a lone surrogate, which
 * cannot be encoded in UTF-8, becomes U+FFFD. The check is per code point, so no control-character
 * pattern is needed.
 */
function isXmlCharacter(code: number): boolean {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}

function sanitizeXmlText(value: string): string {
  let sanitized = "";

  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;

    if (code >= 0xd800 && code <= 0xdfff) {
      sanitized += "\uFFFD";
    } else if (isXmlCharacter(code)) {
      sanitized += character;
    }
  }

  return sanitized;
}

/** Escapes text for element content and for double- or single-quoted attribute values. */
export function xmlText(value: string): string {
  return sanitizeXmlText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
