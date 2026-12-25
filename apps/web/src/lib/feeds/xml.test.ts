// @vitest-environment node
import { describe, expect, it } from "vitest";

import { xmlText } from "./xml";

describe("xmlText", () => {
  it("escapes markup and quotes so untrusted text cannot open an element or attribute", () => {
    expect(xmlText(`<script>alert("x") & 'y'</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;) &amp; &apos;y&apos;&lt;/script&gt;",
    );
  });

  it("removes characters that XML 1.0 forbids and keeps tab, newline and carriage return", () => {
    expect(xmlText("a\u0000b\u0008c\tline\nnext\r\u001F\uFFFE\uFFFF")).toBe(
      "abc\tline\nnext\r",
    );
  });

  it("replaces unpaired surrogates so the document stays encodable as UTF-8", () => {
    expect(xmlText("ok \uD800 and \uDC00 end")).toBe(
      "ok \uFFFD and \uFFFD end",
    );
  });

  it("keeps valid Unicode, including surrogate pairs and right-to-left text", () => {
    expect(xmlText("Szeged 🌶️ — مرحبا")).toBe("Szeged 🌶️ — مرحبا");
  });
});
