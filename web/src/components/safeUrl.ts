/**
 * Local copy of the SEC-02 allow-list (https, http, mailto). Returns a normalised URL or undefined.
 * TODO(consolidation): replace with src/domain/safeHref once the data-layer task is merged.
 */
export function safeUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  // eslint-disable-next-line no-control-regex
  if (!trimmed || /[\u0000-\u001f\u007f\s]/.test(trimmed)) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.hostname ? parsed.href : undefined;
  if (parsed.protocol === 'mailto:') return parsed.pathname ? parsed.href : undefined;
  return undefined;
}
