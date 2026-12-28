// The review tool's keys (#108): A approves, E edits, R rejects, and the left
// and right arrows move. A field being typed in keeps every key; Escape
// leaves it.
const FIELDS = 'input, select, textarea';

document.addEventListener('keydown', (event) => {
  const { target, key } = event;
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (target instanceof HTMLElement && target.matches(FIELDS)) {
    if (key === 'Escape') target.blur();
    return;
  }
  const control = document.querySelector(
    `[aria-keyshortcuts="${CSS.escape(key.length === 1 ? key.toLowerCase() : key)}"]`,
  );
  if (!(control instanceof HTMLElement)) return;
  event.preventDefault();
  control.click();
  // Opening Edit or Reject goes straight to its field.
  const field = control.parentElement?.querySelector(
    'textarea, input[name="reason"]',
  );
  if (control.tagName === 'SUMMARY' && field instanceof HTMLElement)
    field.focus();
});
