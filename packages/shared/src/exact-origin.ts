const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

// The URL parser accepts '*' inside a host, which CSP reads as a wildcard source; only plain DNS names and IP literals pass.
const plainHostPattern = /^(\[[0-9a-f:.]+\]|[a-z0-9-]+(\.[a-z0-9-]+)*)$/i;

/**
 * Returns the origin of a configured URL for use in a Content-Security-Policy source. Only an
 * http(s) origin with a plain host passes; in production, plain HTTP is allowed only for loopback
 * hosts. Throws for anything else, so a malformed deployment value cannot widen a policy.
 */
export function parseExactOrigin(
  value: string,
  { production }: { production: boolean },
) {
  const url = parseUrl(value);

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !plainHostPattern.test(url.hostname) ||
    (production && url.protocol === "http:" && !loopbackHosts.has(url.hostname))
  ) {
    throw new Error("Invalid exact origin");
  }

  return url.origin;
}

function parseUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    throw new Error("Invalid exact origin");
  }
}
