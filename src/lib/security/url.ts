/**
 * University links (websites, official portals) are admin-entered and shown
 * to students. Only plain https URLs on public hostnames are allowed: no
 * javascript:, data:, credentials in the URL, IP literals or internal hosts.
 * The server never fetches these URLs, so there is no SSRF surface.
 */
export function safeExternalUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "443") return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[")) return null;
  if (!/^[a-z0-9.-]+$/.test(host)) return null; // rejects punycode-free homoglyph tricks in raw unicode
  return u.toString();
}

/** Internal redirect targets after login: must be a same-site path. */
export function safeRedirectPath(input: string | null | undefined, fallback = "/dashboard"): string {
  if (!input || !input.startsWith("/") || input.startsWith("//") || input.startsWith("/\\")) return fallback;
  return input;
}
