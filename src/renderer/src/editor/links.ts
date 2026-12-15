/** "example.com" → "https://example.com", "me@example.com" → "mailto:…". Null when it is not an address. */
export function cleanLink(input: string): string | null {
  const v = input.trim();
  if (!v || /\s/.test(v)) return null;
  if (/^(https?:\/\/|mailto:|tel:|#)./i.test(v) || /^[\w-]+\.html(#[\w-]+)?$/i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(v)) return null; // javascript: and other schemes
  if (/^[^@/]+@[^@/]+\.[^@/]+$/.test(v)) return `mailto:${v}`;
  if (/^\+?[\d().-]{6,}$/.test(v)) return `tel:${v}`;
  return /^[^/]+\.[^/.]+/.test(v) ? `https://${v}` : null;
}
