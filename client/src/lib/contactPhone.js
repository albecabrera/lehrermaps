export function contactPhoneHref(value) {
  const text = String(value || '').trim();
  if (!/^\+?[0-9 ()/.-]+$/.test(text)) return null;
  const number = text.replace(/[ ()/.-]/g, '');
  return /^\+?[0-9]{5,16}$/.test(number) ? `tel:${number}` : null;
}
