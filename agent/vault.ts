/**
 * Keeps personal details away from the AI model.
 *
 * The model works on masked text such as "send Rs 48,500 to [UPI_1]". The tools still check the real
 * value, because the server swaps the token back before a tool runs. Secrets (OTP, PIN, CVV, card numbers)
 * are dropped for good: nothing in the app needs them.
 */
import { IFSC_RE, PHONE_RE, UPI_RE, extractLinks, refang } from "./extract.ts";

export type Vault = Record<string, string>;

const TOKEN_RE = /\[(?:PHONE|UPI|ACCOUNT|REF|EMAIL|ID)_\d+\]/g;

const luhn = (digits: string) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
};

export function mask(input: string, vault: Vault): { text: string; vault: Vault; hidden: number } {
  const out: Vault = { ...vault };
  let hidden = 0;
  const token = (kind: string, value: string) => {
    hidden++;
    const same = kind === "PHONE" ? (v: string) => v.replace(/\D/g, "").slice(-10) : (v: string) => v.toLowerCase();
    const known = Object.entries(out).find(([k, v]) => k.startsWith(`[${kind}_`) && same(v) === same(value));
    if (known) return known[0];
    const n = Object.keys(out).filter((k) => k.startsWith(`[${kind}_`)).length + 1;
    const key = `[${kind}_${n}]`;
    out[key] = value;
    return key;
  };

  let text = joinLetters(refang(input));

  // Park links and bank branch codes: they are not personal and the model needs to read them.
  const parked: string[] = [];
  const park = (s: string) => `\u0001${parked.push(s) - 1}\u0002`;
  for (const link of extractLinks(text)) text = text.split(link).join(park(link.replace(/[?#].*$/, (q) => (q.length > 1 ? "?[hidden]" : q))));
  text = text.replace(IFSC_RE, park);

  // Secrets go first and are never kept.
  text = text.replace(
    /\b((?:otp|o\.t\.p|one[- ]time password|upi pin|m-?pin|atm pin|pin|cvv|password|passcode|ओटीपी|पिन)(?:\s*(?:no\.?|number|code|is|was|:|=|-|hai|है|आहे))*\s*)(\d{3,8})\b(?!\s*code)/gi,
    (_m, lead: string) => (hidden++, `${lead}[SECRET]`),
  );
  text = text.replace(/\b\d(?:[ -]?\d){12,18}\b/g, (m) => {
    const d = m.replace(/\D/g, "");
    return /^[3-6]/.test(d) && d.length <= 19 && luhn(d) ? (hidden++, "[CARD]") : m;
  });

  text = text.replace(/\b[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi, (m) => token("EMAIL", m));
  text = text.replace(UPI_RE, (m) => token("UPI", m));
  text = text.replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, (m) => token("ID", m)); // PAN
  text = text.replace(/\b(aadhaar|aadhar|आधार)(\D{0,20})(\d{4}[ -]?\d{4}[ -]?\d{4})\b/gi, (_m, a: string, b: string, c: string) => `${a}${b}${token("ID", c)}`);
  text = text.replace(
    /\b((?:utr|rrn|ref(?:erence)?|txn|transaction|upi ref)(?:\s*(?:id|no\.?|number|#|:|-|is))*\s*)([A-Z0-9]*\d[A-Z0-9]{7,24})\b/gi,
    (_m, a: string, b: string) => `${a}${token("REF", b)}`,
  );
  text = text.replace(/\b((?:a\/?c|acct?|account|खाता|खाते)(?:\s*(?:no\.?|number|#|:|-|is))*\s*)(\d(?:[ -]?\d){7,17})\b/gi, (_m, a: string, b: string) => `${a}${token("ACCOUNT", b)}`);
  text = text.replace(PHONE_RE, (m) => token("PHONE", m.trim()));
  text = text.replace(/\b\d{9,18}\b/g, (m) => token(m.length === 12 ? "REF" : "ACCOUNT", m));

  text = text.replace(/\u0001(\d+)\u0002/g, (_m, i: string) => parked[Number(i)] ?? "");
  return { text, vault: out, hidden };
}

/** Phones write the Marathi letter in "app" as two characters, which some fonts draw broken. This is the single letter. */
export const joinLetters = (text: string) => text.replace(/अ\u200d?ॅ/g, "ॲ");

export const unmask = (text: string, vault: Vault) => joinLetters(text).replace(TOKEN_RE, (t) => vault[t] ?? t);
export const tokensIn = (text: string) => text.match(TOKEN_RE) ?? [];
export const unknownTokens = (text: string, vault: Vault) => tokensIn(text).filter((t) => !(t in vault));
/** The tokens of one kind, used to know what still has to be checked. */
export const tokensOf = (kind: "PHONE" | "UPI", vault: Vault) => Object.keys(vault).filter((k) => k.startsWith(`[${kind}_`));
