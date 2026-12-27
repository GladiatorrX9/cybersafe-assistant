/** Finds the things in a message that can be checked. Pure functions, shared by the server and the browser. */
export interface Indicators {
  links: string[];
  upis: string[];
  phones: string[];
  ifscs: string[];
  senders: string[];
}

const uniq = (xs: string[]) => [...new Set(xs)];

/** hxxp://evil[.]com -> http://evil.com */
export const refang = (s: string) =>
  s.replace(/\bhxxp/gi, "http").replace(/\[\s*(?:\.|dot)\s*\]|\(\s*(?:\.|dot)\s*\)/gi, ".").replace(/[\u200b-\u200d\u2060\ufeff]/g, "");

const TLDS =
  "com|in|net|org|info|biz|xyz|top|online|site|shop|store|club|live|app|dev|io|co|me|cc|vip|icu|buzz|click|link|support|help|ly|gl|gy|gd|at|ru|cn|tk|ml|ga|cf|bank|page|website|space|pro|work|loan|win|cyou|sbs|lol|rest|cfd|example";
const URL_RE = new RegExp(
  String.raw`\bhttps?:\/\/[^\s<>"'\u0900-\u097f]+|\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:${TLDS})\b(?:\/[^\s<>"'\u0900-\u097f]*)?`,
  "gi",
);
const EMAIL_RE = /\b[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi;
export const UPI_RE = /\b[a-z0-9][a-z0-9._-]{1,63}@[a-z][a-z0-9]{1,24}\b(?!\.[a-z0-9])/gi;
export const IFSC_RE = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
const SENDER_RE = /\b[A-Z]{2}-[A-Z0-9]{3,8}(?:-[PSTG])?\b/g;
export const PHONE_RE =
  /(?<![\w@.-])(?:\+\d{1,3}[\s-]?(?:\(\d{1,4}\)[\s-]?)?\d(?:[\s-]?\d){6,12}|(?:0|91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|1(?:60[01]|40|800|860)(?:[\s-]?\d){4,8})(?![\w@-]*@)(?!\d)/g;

export function extractLinks(input: string): string[] {
  const text = refang(input);
  const emails = text.match(EMAIL_RE) ?? [];
  const found = (text.match(URL_RE) ?? []).map((u) => u.replace(/[),.;:!?\]]+$/, ""));
  return uniq(found).filter((u) => !emails.some((e) => e.toLowerCase().endsWith("@" + u.toLowerCase())));
}

export function extract(input: string): Indicators {
  const text = refang(input);
  const noLinks = extractLinks(text).reduce((t, l) => t.split(l).join(" "), text).replace(EMAIL_RE, " ");
  const upis = uniq((noLinks.match(UPI_RE) ?? []).map((s) => s.toLowerCase()));
  const noUpi = noLinks.replace(UPI_RE, " ");
  return {
    links: extractLinks(text),
    upis,
    phones: uniq((noUpi.match(PHONE_RE) ?? []).map((s) => s.trim())),
    ifscs: uniq(text.match(IFSC_RE) ?? []),
    senders: uniq(noLinks.match(SENDER_RE) ?? []),
  };
}
