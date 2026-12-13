// VERIDIAN — Keyboard shortcuts, focus restoration & CSV export.
((R) => {
'use strict';
const byId = (id) => document.getElementById(id);
const captureFocusState = () => {
  const e = document.activeElement;
  return e?.id ? { id: e.id, s: e.selectionStart ?? null, e: e.selectionEnd ?? null } : null;
};
const restoreFocusState = (sv) => {
  const el = sv && byId(sv.id);
  if (el) { el.focus(); if (sv.s !== null && el.setSelectionRange) el.setSelectionRange(sv.s, sv.e ?? sv.s); }
};
const triggerTextDownload = (name, text) => {
  const u = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: u, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 500);
};
const bindKeyboardShortcuts = (onEscape) => document.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT/.test(e.target?.tagName || '')) return e.key === 'Escape' && e.target.blur();
  if (e.key === '/') { e.preventDefault(); byId('radar-search')?.focus(); }
  else if (e.key === 'Escape') onEscape();
});
R.Feel = { captureFocusState, restoreFocusState, triggerTextDownload, bindKeyboardShortcuts };
})(globalThis.VeridianRadar ||= {});
