export const SHORT_LINK_CODE_PATTERN = /^(?:[A-Za-z0-9_-]{12}|[A-Za-z0-9_-]{16})$/;

export function isValidShortLinkCode(value) {
  return typeof value === 'string' && SHORT_LINK_CODE_PATTERN.test(value);
}

export function normalizeShortLinkUrl(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!input || /\s/.test(input) || input.startsWith('//')) return null;
  // A colon after the hostname is a valid scheme-less port (for example
  // `example.org:8443/path`), while other explicit schemes must be rejected.
  const hasExplicitScheme = /^[a-z][a-z\d+.-]*:/i.test(input);
  const isSchemeLessHostPort = /^[^/:?#\s]+:\d+(?:[/?#]|$)/.test(input);
  if (hasExplicitScheme && !/^https?:\/\//i.test(input) && !isSchemeLessHostPort) return null;

  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}
