/** Checks on the model's own work. The agent can't talk its way past these: they are code, not prompt. */
import type { CaseFile, PlanStep } from "./types.ts";
import { CONTACTS } from "./contacts.ts";
import { extract } from "./extract.ts";
import { tokensOf, unknownTokens, type Vault } from "./vault.ts";

export const flat = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[“”"'‘’`*_]/g, "").replace(/[\s\u00a0]+/g, " ").trim();

export const quoteIsReal = (quote: string, sourceText: string) => {
  const q = flat(quote).replace(/[\s.,!…]+$/, ""); // a full stop added at the end is not an invention
  return q.length > 2 && flat(sourceText).includes(q);
};

const canonLink = (s: string) => s.toLowerCase().replace(/^https?:\/\//, "").replace(/[?#].*$/, "").replace(/\/+$/, "");

/** What the message contains that can be checked and hasn't been. */
export function uncheckedIndicators(masked: string, checked: Set<string>, vault: Vault): string[] {
  const found = extract(masked);
  const seenLinks = [...checked].filter((c) => c.startsWith("link:")).map((c) => c.slice(5));
  return [
    ...found.links.slice(0, 5).filter((l) => !seenLinks.includes(canonLink(l))).map((l) => `link ${l} (inspect_link)`),
    ...tokensOf("UPI", vault).filter((t) => masked.includes(t)).slice(0, 4).filter((t) => !checked.has(t)).map((t) => `UPI ID ${t} (check_upi_id)`),
    ...tokensOf("PHONE", vault).filter((t) => masked.includes(t)).slice(0, 4).filter((t) => !checked.has(t)).map((t) => `phone number ${t} (check_phone_number)`),
    ...found.senders.slice(0, 3).filter((s) => !checked.has(s)).map((s) => `SMS sender ${s} (check_sms_sender)`),
    ...found.ifscs.slice(0, 3).filter((s) => !checked.has(s)).map((s) => `IFSC ${s} (lookup_ifsc)`),
  ];
}

export const checkKey = (tool: string, target: string) => (tool === "inspect_link" ? `link:${canonLink(target)}` : target.trim());

const MONEY_OR_CODE = /\d[\d,./:-]*\d|\d/g;
const digitsOf = (s: string) => s.replace(/\D/g, "").replace(/^0+(?=\d)/, "");

/** Numbers in a draft that the case does not contain. Short ones (steps, "2 days") are ignored. */
export function inventedNumbers(body: string, facts: string): string[] {
  const known = new Set<string>();
  for (const m of facts.match(MONEY_OR_CODE) ?? []) {
    known.add(digitsOf(m));
    for (const part of m.split(/[/:.-]/)) known.add(digitsOf(part));
  }
  const withoutTokens = body.replace(/\[[A-Z]+_\d+\]/g, " ");
  const bad = (withoutTokens.match(MONEY_OR_CODE) ?? []).filter((m) => {
    const d = digitsOf(m);
    if (d.length < 3 || known.has(d)) return false;
    const parts = m.split(/[/:.-]/).map(digitsOf).filter((p) => p.length >= 3);
    return !(parts.length && /[/:.-]/.test(m) && parts.every((p) => known.has(p)));
  });
  return [...new Set(bad)];
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const iso = (y: string, m: number, d: string) => `${y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`;

/** Every full date in a text, as YYYY-MM-DD with the words it came from. */
function datesIn(text: string): [date: string, words: string][] {
  const out: [string, string][] = [];
  for (const m of text.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) out.push([m[0], m[0]]);
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/g)) out.push([iso(m[3]!, Number(m[2]), m[1]!), m[0]]);
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9}),?\s+(20\d\d)\b/g)) if (MONTHS.includes(m[2]!.slice(0, 3).toLowerCase())) out.push([iso(m[3]!, MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()) + 1, m[1]!), m[0]]);
  for (const m of text.matchAll(/\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/g)) if (MONTHS.includes(m[1]!.slice(0, 3).toLowerCase())) out.push([iso(m[3]!, MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase()) + 1, m[2]!), m[0]]);
  return out;
}

/** Dates in a draft that are still to come and aren't one of the deadlines. A model can write next year's date for today. */
export function futureDates(body: string, today: string, file: CaseFile): string[] {
  const d = file.deadlines;
  const fine = new Set(d ? [d.report_by, d.bank_reply_by, d.ombudsman_from] : []);
  return [...new Set(datesIn(body).filter(([date]) => date > today && !fine.has(date)).map(([, words]) => words))];
}

const OWN = /((?:\b(?:my|our)|मेरा|मेरे|मेरी|माझा|माझे|माझी)\s+(?:[\p{L}\p{M}'’]+\s+){0,3}(?:number|no\.?|phone|mobile|id|नंबर|मोबाइल|मोबाईल|फ़ोन|फोन)\s*(?:is|:|-|है|आहे)?\s*|\b(?:call|contact|reach)\s+me\s+(?:back\s+)?(?:at|on)\s+)(\[(PHONE|EMAIL)_\d+\])/giu;
const SIGN_OFF = /(?:yours (?:faithfully|sincerely|truly)|regards|भवदीय|धन्यवाद|आपला|आपली)[\s\S]*$/i;

/** A draft must not give a number from the case as the person's own, unless they said it is theirs. It's usually the scammer's. */
export function notTheirs(body: string, theirWords: string): string {
  const theirs = new Set([...theirWords.matchAll(OWN)].map((m) => m[2]));
  const blank = (kind: string) => (kind === "PHONE" ? "[your phone number]" : "[your email]");
  return body
    .replace(OWN, (all, lead: string, token: string, kind: string) => (theirs.has(token) ? all : lead + blank(kind)))
    .replace(SIGN_OFF, (end) => end.replace(/\[(PHONE|EMAIL)_\d+\]/g, (token, kind: string) => (theirs.has(token) ? token : blank(kind))));
}

const DEMAND = /\b(?:ask\w*|demand\w*|want\w*|request\w*|more|further|additional|another|now)\b|माँग|मांग|और|आणखी|मागत|मागित/i;
const PLACE = /\[ACCOUNT_\d+\]|\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
const sentences = (text: string) => text.split(/(?<=[.!?।])\s+|\n+/);

/** Takes out lines that present the account they are now asking for as the place where the money went. */
export function wrongAccount(body: string, masked: string): { body: string; removed: string[] } {
  const from = sentences(masked);
  const demanded = (place: string) => {
    const said = from.filter((s) => s.includes(place));
    return said.length > 0 && said.every((s) => DEMAND.test(s));
  };
  const removed: string[] = [];
  const kept = body.split("\n").map((line) => {
    const good = line.split(/(?<=[.!?।])\s+/).filter((s) => {
      const wrong = (s.match(PLACE) ?? []).some(demanded) && !DEMAND.test(s);
      if (wrong) removed.push(s.trim());
      return !wrong;
    });
    return good.length || !line.trim() ? good.join(" ") : null;
  });
  return { body: kept.filter((l) => l !== null).join("\n"), removed };
}

const CLAIMS = /\b(?:have|has|had)\s+(?:already\s+|also\s+)?(?:reported|informed|notified|lodged|filed|registered|complained)\b[^.\n]*/i;

/** A draft must not say that a report was made, unless the person said so. Nothing has been sent yet. */
export function claimsReport(body: string, theirWords: string): string {
  const said = /\b(?:called|reported|complained|informed|filed|told)\b|शिकायत|तक्रार/i.test(theirWords) && /1930|police|bank|cyber|बैंक|बँक|पुलिस|पोलीस/i.test(theirWords);
  return said ? "" : (body.match(CLAIMS)?.[0] ?? "").trim();
}

/** Clock times as minutes past 12, so 1:28 AM, 01:28 and 13:28 can be compared. */
function clockTimes(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\b(\d{1,2})[:.](\d{2})\b/g)) if (Number(m[1]) < 24 && Number(m[2]) < 60) out.push((Number(m[1]) % 12) * 60 + Number(m[2]));
  for (const m of text.matchAll(/\b(\d{1,2})\s*(?:[ap]\.?m\b|बजे|वाजता)/gi)) out.push((Number(m[1]) % 12) * 60);
  return out;
}

/** True when a timeline entry gives a clock time that nobody gave. */
export function inventedTime(time: string, facts: string): boolean {
  const known = new Set(clockTimes(facts));
  return clockTimes(time).some((t) => !known.has(t));
}

const OFFICIAL = new RegExp(CONTACTS.flatMap((c) => (c.url ? [new URL(c.url).hostname.replace(/^www\./, "").replace(/\./g, "\\.")] : [])).map((h) => `(?<![\\w.-])(?:https?://)?(?:www\\.)?${h}/?(?![\\w-]|\\.\\w)`).join("|"), "gi");
const CONTACTISH = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|in|org|net|gov)\b/i;

export function planProblems(steps: PlanStep[], lostMoney: boolean, vault: Vault, nothingLost = false, realSites: string[] = []): string[] {
  const out: string[] = [];
  // A step may name an address from the message only when the check showed that it really belongs to that office or company.
  const known = realSites.length ? new RegExp(`(?<![\\w.-])(?:https?://)?(?:${realSites.map((h) => h.replace(/^www\./, "").replace(/\./g, "\\.")).map((h) => `(?:www\\.)?${h}`).join("|")})(?:/[\\w/-]*)?(?![\\w-]|\\.\\w)`, "gi") : null;
  for (const s of steps) {
    const all = `${s.title} ${s.detail}`;
    const plainWords = known ? all.replace(OFFICIAL, "").replace(known, "") : all.replace(OFFICIAL, "");
    const site = plainWords.match(/(?:https?:\/\/|www\.)\S+|\b[a-z0-9.-]+\.(?:com|in|org|net|gov)\b/i)?.[0];
    if (CONTACTISH.test(plainWords)) out.push(`The step "${s.title}" contains the web address ${site ?? ""}. Write "the official website" or "the app" in place of it.`);
    const long = (all.replace(/\[[A-Z]+_\d+\]/g, " ").match(/\d[\d\s-]{5,}\d/g) ?? []).filter((n) => digitsOf(n).length >= 7);
    if (long.length) out.push(`The step "${s.title}" contains a long number. Remove it and set "contact" instead.`);
    const unknown = unknownTokens(all, vault);
    if (unknown.length) out.push(`The step "${s.title}" uses ${unknown.join(", ")}, which doesn't exist.`);
  }
  if (nothingLost && steps.some((s) => s.contact === "helpline_1930")) out.push("Nothing was lost, and 1930 is for money already gone. Use the contact chakshu to report the message.");
  if (lostMoney) {
    const now = steps.filter((s) => s.when === "now").map((s) => s.contact);
    if (now[0] !== "helpline_1930") out.push("Money was lost, so the first 'now' step must have the contact helpline_1930.");
    if (!now.includes("your_bank")) out.push("Money was lost, so a 'now' step must have the contact your_bank.");
    if (!steps.some((s) => s.contact === "ncrp")) out.push("Money was lost, so one step must have the contact ncrp for the written complaint.");
  }
  return out;
}

/** Everything a draft is allowed to draw numbers from. */
export function caseFacts(file: CaseFile, masked: string, now: string): string {
  return [
    masked,
    now,
    file.transcript,
    JSON.stringify(file.answers),
    file.deadlines ? [file.deadlines.paid_at, file.deadlines.report_by, file.deadlines.bank_reply_by, file.deadlines.ombudsman_from].join(" ") : "",
    JSON.stringify(file.checks.map((c) => [c.target, ...c.facts])),
    "1930 14448 14416 112",
  ].join(" ");
}
