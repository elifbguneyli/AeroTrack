/**
 * Returns a normalised URL only for the allowed schemes (https, http, mailto); otherwise undefined.
 * Use for every user-entered link before rendering it in an href (SEC-02).
 */
export function safeHref(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  // reject whitespace and control characters (charCode check avoids a control-char regex)
  for (const ch of trimmed) {
    const code = ch.charCodeAt(0);
    if (code <= 0x20 || code === 0x7f) return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    return parsed.hostname ? parsed.href : undefined;
  }
  if (parsed.protocol === 'mailto:') return parsed.pathname ? parsed.href : undefined;
  return undefined;
}
