// Text made safe to write into a regular expression. Never shipped, nothing from Loupe.

/** `text` with the characters a regular expression reads escaped, so it matches itself. */
export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
