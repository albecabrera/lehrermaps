const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]';

export function isThemeToggleShortcut(event) {
  return Boolean(
    event
    && event.shiftKey
    && (event.metaKey || event.ctrlKey)
    && !event.altKey
    && !event.isComposing
    && event.key?.toLowerCase() === 'l'
  );
}

export function isEditingTarget(target) {
  if (!target || typeof target !== 'object') return false;
  if (target.isContentEditable) return true;
  return typeof target.closest === 'function' && Boolean(target.closest(EDITABLE_SELECTOR));
}
