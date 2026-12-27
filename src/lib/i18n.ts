/**
 * Interface text is written in English where it is used and looked up in the
 * Bangla dictionary when Bangla is on. Anything without a translation, such as
 * a message from the API, stays as it is.
 */
export type Language = "en" | "bn";
type Values = Record<string, string | number>;
let words: Record<string, string> | undefined;

export function t(text: string, values?: Values): string {
  const found = words?.[text] ?? text;
  return values
    ? found.replace(/\{(\w+)\}/g, (all, key) =>
        key in values ? String(values[key]) : all,
      )
    : found;
}
/** Picks the wording for one or many. `{n}` is the number. */
export const count = (n: number, one: string, many: string, values?: Values) =>
  t(n === 1 ? one : many, { n: n.toLocaleString("en-US"), ...values });
export const language = (): Language => (words ? "bn" : "en");
/** Bangla month names with the digits used in codes and quantities. */
export const dateLocale = () => (words ? "bn-BD-u-nu-latn" : "en-GB");
export function setWords(next?: Record<string, string>) {
  words = next;
}
const key = "stockflow:language";
export function savedLanguage(): Language {
  try {
    return localStorage.getItem(key) === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}
export function rememberLanguage(code: Language) {
  try {
    localStorage.setItem(key, code);
  } catch {
    // Private windows can refuse storage. The choice then lasts for this visit.
  }
}
