// Chromium can match :focus-visible on a pointer-focused control after any key.
// Record actual keyboard navigation separately from typing and browser shortcuts.
export function initializeFocusInput(doc = document) {
  const root = doc.documentElement;
  doc.addEventListener('pointerdown', () => {
    root.dataset.focusInput = 'pointer';
  }, true);
  doc.addEventListener('keydown', event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const navigation = event.target.closest?.('[role=tab], [role=menu], [role=listbox], [role=combobox]');
    const movesFocus = navigation && /^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(event.key);
    if (event.key === 'Tab' || movesFocus && !event.shiftKey || event.shiftKey && event.key === 'F10' || event.key === 'ContextMenu') {
      root.dataset.focusInput = 'keyboard';
    }
  }, true);
}
