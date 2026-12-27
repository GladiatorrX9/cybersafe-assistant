/**
 * Spots the same scammer across cases, from what people chose to share.
 *
 * What is kept for a shared number, UPI ID or website: a scrambled code of it, the kind of scam and the day.
 * The code is a keyed one-way hash, so the store alone doesn't show what was shared. Nothing about the person or their case is kept.
 * A second mark, made from the connection and that one item, stops the same person from adding to the count twice.
 */
import { createHmac } from "node:crypto";
import type { CaseFile, Shareable, ShareKind } from "./types.ts";
import { SHORTENERS } from "./net.ts";

export const KINDS = ["fake_police_or_arrest", "bank_or_kyc", "qr_or_refund", "job_or_task", "investment", "parcel_or_fine", "loan_or_blackmail", "family_or_friend", "shopping_or_rent", "prize_or_gift", "tech_support", "other"] as const;
export type Kind = (typeof KINDS)[number];

export interface Entry { day: string; kind: Kind }

/** The only two things the app needs from a database. Netlify Blobs does it now, and a Postgres table can take its place. */
export interface ReportStore {
  /** Saves one report. The same mark on the same item replaces the earlier one, so it never counts twice. */
  save(item: string, mark: string, entry: Entry): Promise<void>;
  find(item: string): Promise<Entry[]>;
}

/** Old reports stop counting, because numbers are given to new people. */
const KEEP_DAYS = 180;
/** Below this many people, a report is mentioned and changes nothing. One angry person must not mark a number. */
export const ENOUGH = 3;

const scramble = (secret: string, ...parts: string[]) => createHmac("sha256", secret).update(parts.join("\n")).digest("hex").slice(0, 40);

export function normal(kind: ShareKind, value: string): string {
  if (kind === "phone") {
    const d = value.replace(/\D/g, "");
    return value.trim().startsWith("+") && !d.startsWith("91") ? d : d.slice(-10);
  }
  return value.trim().toLowerCase().replace(/^www\./, "");
}

export interface Seen { count: number; last: string; kind: Kind }

export function reports(store: ReportStore, secret: string) {
  const code = (kind: ShareKind, value: string) => scramble(secret, "item", kind, normal(kind, value));
  return {
    async share(item: Shareable, kind: Kind, connection: string, day: string): Promise<void> {
      const key = code(item.kind, item.value);
      await store.save(key, scramble(secret, "mark", connection, key), { day, kind });
    },
    async seen(kind: ShareKind, value: string, today: string): Promise<Seen | null> {
      const from = new Date(Date.parse(today) - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
      const found = (await store.find(code(kind, value))).filter((e) => e.day >= from && KINDS.includes(e.kind));
      if (!found.length) return null;
      const tally = new Map<Kind, number>();
      for (const e of found) tally.set(e.kind, (tally.get(e.kind) ?? 0) + 1);
      return { count: found.length, last: found.map((e) => e.day).sort().at(-1)!, kind: [...tally].sort((a, b) => b[1] - a[1])[0]![0] };
    },
  };
}

const KIND_WORDS: Record<Kind, string> = {
  fake_police_or_arrest: "fake police or arrest", bank_or_kyc: "a fake bank or KYC message", qr_or_refund: "a QR code or refund trick", job_or_task: "a fake job", investment: "a fake investment",
  parcel_or_fine: "a fake parcel or fine", loan_or_blackmail: "a loan threat or blackmail", family_or_friend: "someone posing as family or a friend", shopping_or_rent: "a shopping or rent scam",
  prize_or_gift: "a fake prize", tech_support: "fake tech support", other: "another kind of scam",
};

export const seenFact = (s: Seen) =>
  `Reported here ${s.count === 1 ? "once" : `${s.count} times`} by people who used this app, last on ${s.last}, ${s.count === 1 ? "as" : "most often as"} ${KIND_WORDS[s.kind]}. Nobody has verified these reports.`;

/** What the person can choose to share after a scam verdict: only things the checks looked at, and never an official or shared site. */
export function shareable(file: CaseFile): Shareable[] {
  if (file.verdict?.level !== "scam" && file.verdict?.level !== "likely_scam") return [];
  const out: Shareable[] = [];
  for (const c of file.checks) {
    if (c.status === "good" || c.shared) continue;
    const kind: ShareKind | null = c.tool === "check_upi_id" ? "upi" : c.tool === "check_phone_number" ? "phone" : c.tool === "inspect_link" ? "site" : null;
    if (!kind) continue;
    if (kind === "site" && (!/^[a-z0-9.-]+\.[a-z0-9-]+$/.test(c.target) || SHORTENERS.has(c.target) || c.target.endsWith(".example") || /^[\d.]+$/.test(c.target))) continue;
    if (kind === "phone" && normal(kind, c.target).length < 10) continue;
    if (!out.some((x) => x.kind === kind && normal(kind, x.value) === normal(kind, c.target))) out.push({ kind, value: c.target });
  }
  return out.slice(0, 6);
}
