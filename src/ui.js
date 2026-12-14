export const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}" /></svg>`;
export const byId = id => document.getElementById(id);
