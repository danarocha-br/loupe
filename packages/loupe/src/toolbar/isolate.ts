/**
 * An app's own words set inside Loupe's English, between Unicode direction isolates
 * (the string form of `<bdi>`), so an app's right-to-left text keeps to itself. Its own
 * module, so the flag write's Server Action says them too without the panel's words.
 */
export const isolate = (text: string) => `\u2068${text}\u2069`;
