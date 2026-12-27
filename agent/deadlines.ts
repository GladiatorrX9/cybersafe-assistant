/** Works out which RBI rule applies to a payment and the dates that matter. All in Indian time. */
import type { Deadlines } from "./types.ts";

const IST = 5.5 * 3_600_000;
const DAY = 86_400_000;
const NEW_RULE = Date.parse("2027-01-01T00:00:00+05:30");
const SUNSET = Date.parse("2028-01-01T00:00:00+05:30");

export const istDate = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
export const istStamp = (ms: number) => new Date(ms + IST).toISOString().slice(0, 16).replace("T", " ") + " IST";

/** Sundays and the 2nd and 4th Saturdays are bank holidays everywhere. State holidays are not included. */
function isWorkingDay(date: string): boolean {
  const d = new Date(date + "T00:00:00Z");
  if (d.getUTCDay() === 0) return false;
  if (d.getUTCDay() !== 6) return true;
  const nth = Math.ceil(d.getUTCDate() / 7);
  return nth !== 2 && nth !== 4;
}

export function addWorkingDays(date: string, n: number): string {
  let t = Date.parse(date + "T00:00:00Z");
  while (n > 0) {
    t += DAY;
    if (isWorkingDay(new Date(t).toISOString().slice(0, 10))) n--;
  }
  return new Date(t).toISOString().slice(0, 10);
}

export const addDays = (date: string, n: number) => new Date(Date.parse(date + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);

export function computeDeadlines(paidAt: string, loss: number, now = Date.now()): Deadlines | { error: string } {
  const paid = Date.parse(paidAt);
  if (Number.isNaN(paid)) return { error: "paid_at must be a date and time such as 2026-12-26T14:05:00+05:30." };
  if (paid > now + 5 * 60_000) return { error: "paid_at is in the future. Check the date with the victim." };
  if (now - paid > 3 * 365 * DAY) return { error: "paid_at is more than three years ago. Check the date with the victim." };
  const day = istDate(paid);
  const today = istDate(now);
  const fresh = paid >= NEW_RULE;
  const inScheme = fresh && paid < SUNSET;
  const amount = Math.min(25_000, Math.round(loss * 0.85));
  return {
    paid_at: istStamp(paid),
    minutes_since: Math.round((now - paid) / 60_000),
    regime: fresh ? "from-2027" : "until-2026",
    report_by: fresh ? addDays(day, 5) : addWorkingDays(day, 3),
    report_rule: fresh ? "within 5 calendar days of the payment" : "within 3 working days of the bank's alert, counted from the payment day and leaving out only Sundays and 2nd and 4th Saturdays",
    bank_reply_by: addDays(today, fresh ? 45 : 90),
    ombudsman_from: addDays(today, 30),
    compensation: !fresh
      ? { possible: false, amount: null, why: "RBI's compensation covers only payments made on or after 1 January 2027." }
      : !inScheme
        ? { possible: false, amount: null, why: "RBI's compensation covers payments made during 2027." }
        : loss > 50_000
          ? { possible: false, amount: null, why: "RBI's compensation covers losses of up to Rs 50,000." }
          : { possible: true, amount, why: "85% of the net loss, up to Rs 25,000, once in a lifetime, if reported to the bank and to 1930 or cybercrime.gov.in within 5 calendar days." },
    rule_ids: fresh ? ["rbi_from_2027", "rbi_compensation_2027", "ombudsman"] : ["rbi_until_2026", "ombudsman"],
  };
}
