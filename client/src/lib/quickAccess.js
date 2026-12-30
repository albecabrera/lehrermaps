const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /(?<![\w])(?:\+|00)?\d[\d\s()./-]{5,}\d(?![\w])/g;

function unique(values) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function normalizePhone(value) {
  return value.replace(/[\s()./-]/g, '').replace(/^00/, '+');
}

/** Extract copy-ready contact values from free-form contact information. */
export function detectContactDetails(value = '') {
  const source = String(value);
  const emails = unique(source.match(EMAIL_PATTERN) || []);
  const phones = unique((source.match(PHONE_PATTERN) || [])
    .map((phone) => phone.replace(/[.,;:!?]+$/, ''))
    .filter((phone) => {
      const digits = normalizePhone(phone).replace(/\D/g, '');
      return digits.length >= 7 && digits.length <= 15;
    }));
  return { emails, phones };
}

/**
 * Map a pasted note to the existing hub contact schema. Keeping the raw note
 * means the smart capture never drops information that is not structured.
 */
export function buildContactFromFreeText(value = '', title = '') {
  const notes = String(value).trim();
  const details = detectContactDetails(notes);
  const firstLine = notes.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || '';
  const fallbackName = firstLine && !details.emails.includes(firstLine) && !details.phones.includes(firstLine)
    ? firstLine.slice(0, 160)
    : 'Schnellkontakt';
  return {
    category: 'school',
    name: String(title).trim().slice(0, 160) || fallbackName,
    phone: details.phones[0] || '',
    email: details.emails[0] || '',
    class_name: '',
    notes: notes.slice(0, 1000),
    is_favorite: false,
  };
}
