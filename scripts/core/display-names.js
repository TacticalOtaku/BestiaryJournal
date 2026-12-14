/** Keep stored/searchable names intact; templates escape each display segment. */
export function splitDisplayName(value) {
  const parts = String(value ?? "")
    .split(/\s*\/\s*/)
    .filter(Boolean);
  return parts.map((part, index) => (index < parts.length - 1 ? `${part} /` : part));
}

const collators = new Map();

function getCollator(lang) {
  const key = lang ?? globalThis.game?.i18n?.lang ?? "";
  let collator = collators.get(key);
  if (!collator) {
    collator = new Intl.Collator(key || undefined);
    collators.set(key, collator);
  }
  return collator;
}

/** Cached `Intl.Collator` string comparison (respecting Foundry's active UI language). */
export function compareText(left, right, lang) {
  return getCollator(lang).compare(String(left ?? ""), String(right ?? ""));
}
