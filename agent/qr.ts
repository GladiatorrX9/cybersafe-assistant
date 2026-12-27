/**
 * Works out what a QR code asks for. The code itself is read by a decoder on the phone, never by the AI,
 * so a payee or an amount shown here is what is really in the code. Pure functions, shared by the server and the browser.
 */
import type { CheckResult } from "./types.ts";
import { extractLinks } from "./extract.ts";

export const MAX_CODES = 3;
export const MAX_CODE_LENGTH = 1500;

export type QrContent =
  | { kind: "pay"; payee: string; name: string; amount: string; note: string; auto: boolean }
  | { kind: "link"; url: string; host: string }
  | { kind: "device"; app: string }
  | { kind: "wifi"; network: string }
  | { kind: "call"; number: string }
  | { kind: "text"; text: string };

const tidy = (s: string | null | undefined, max = 80) => (s ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const amountOf = (s: string | null) => (s && /^\d{1,9}(\.\d{1,2})?$/.test(s) && Number(s) > 0 ? Number(s).toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "");

/** The tag, length, value format of the printed codes in shops (BharatQR). Null when it isn't one. */
function shopCode(s: string): Map<string, string> | null {
  const out = new Map<string, string>();
  for (let i = 0; i < s.length; ) {
    const head = s.slice(i, i + 4);
    if (!/^\d{4}$/.test(head)) return null;
    const size = Number(head.slice(2));
    const value = s.slice(i + 4, i + 4 + size);
    if (value.length < size) return null;
    out.set(head.slice(0, 2), value);
    i += 4 + size;
  }
  return out;
}

export function readPayload(raw: string): QrContent {
  const s = raw.trim().slice(0, MAX_CODE_LENGTH);
  const upi = s.match(/^(?:upi|phonepe|paytmmp|tez|gpay|bhim|credpay):\/\/(?:upi\/)?([a-z]*)\/?\?(.+)$/i);
  if (upi) {
    const q = new URLSearchParams(upi[2]!);
    const payee = tidy(q.get("pa")).toLowerCase();
    if (/^[^@\s]+@[^@\s]+$/.test(payee)) return { kind: "pay", payee, name: tidy(q.get("pn")), amount: amountOf(q.get("am")), note: tidy(q.get("tn")), auto: /mandate/i.test(upi[1]!) || q.has("recur") };
  }
  if (s.startsWith("000201")) {
    const tags = shopCode(s);
    for (const [tag, value] of tags ?? []) {
      if (Number(tag) < 26 || Number(tag) > 51) continue;
      const payee = [...(shopCode(value)?.values() ?? [])].find((v) => /^[\w.-]{2,}@[a-z][\w]+$/i.test(v));
      if (payee) return { kind: "pay", payee: payee.toLowerCase(), name: tidy(tags!.get("59")), amount: amountOf(tags!.get("54") ?? null), note: "", auto: false };
    }
  }
  // Codes that sign another phone or computer in to the person's own account.
  if (/^2@[\w+/=-]{20}/.test(s) || /^https:\/\/wa\.me\/settings\/linked_devices/i.test(s)) return { kind: "device", app: "WhatsApp" };
  if (/^tg:\/\/login/i.test(s)) return { kind: "device", app: "Telegram" };
  if (/^sgnl:\/\/linkdevice/i.test(s)) return { kind: "device", app: "Signal" };
  if (/^wifi:/i.test(s)) return { kind: "wifi", network: tidy(s.match(/(?:^wifi:|;)S:((?:\\.|[^;\\])*)/i)?.[1]?.replace(/\\(.)/g, "$1")) };
  if (/^(?:tel|smsto|sms):/i.test(s)) return { kind: "call", number: tidy(s.replace(/^[a-z]+:/i, "").split(/[:?]/)[0], 30) };
  const link = /^https?:\/\//i.test(s) ? s : extractLinks(s)[0] === s ? s : "";
  if (link && !/\s/.test(link)) {
    try {
      const u = new URL(/^https?:/i.test(link) ? link : `http://${link}`);
      return { kind: "link", url: link, host: u.hostname.toLowerCase() };
    } catch { /* not an address after all */ }
  }
  return { kind: "text", text: tidy(s, 300) };
}

/** The line that joins the case, so the usual checks and gates also cover what is in the code. */
export function qrLine(c: QrContent): string {
  if (c.kind === "pay") return `QR code in the picture: it ${c.auto ? "sets up an automatic payment" : "pays"} UPI ID ${c.payee}, ${c.amount ? `Rs ${c.amount}` : "no amount set"}${c.name ? `, name typed into the code: ${c.name}` : ""}${c.note ? `, note: ${c.note}` : ""}.`;
  if (c.kind === "link") return `QR code in the picture: it opens ${c.url}`;
  if (c.kind === "device") return `QR code in the picture: it signs another device in to the ${c.app} account of whoever scans it.`;
  if (c.kind === "wifi") return `QR code in the picture: it joins the Wi-Fi network ${c.network}.`;
  if (c.kind === "call") return `QR code in the picture: it calls or texts ${c.number}.`;
  return `QR code in the picture: it holds this text: ${c.text}`;
}

const PIN = "Scanning a code and entering your UPI PIN always sends money out. It never brings money in.";

export function qrCheck(c: QrContent): CheckResult {
  const base = { tool: "read_qr" };
  if (c.kind === "pay") {
    return {
      ...base,
      target: c.payee,
      status: c.auto ? "warn" : "info",
      summary: c.auto ? `This code sets up automatic payments to ${c.payee}${c.amount ? `, up to Rs ${c.amount}` : ""}.` : `Scanning this code pays ${c.payee}${c.amount ? ` Rs ${c.amount}` : ". You would type the amount yourself"}.`,
      facts: [
        PIN,
        ...(c.name ? [`The name in the code is "${c.name}". Whoever makes a code can type any name. Your UPI app shows the bank's name for the account before you pay.`] : ["The code gives no name."]),
        ...(c.note ? [`The note in the code says "${c.note}".`] : []),
        ...(c.auto ? ["An automatic payment can take money again later. You can cancel it in your UPI app."] : []),
      ],
    };
  }
  if (c.kind === "link") return { ...base, target: c.host, status: "info", summary: `This code opens ${c.host}.`, facts: ["I read the address without opening it."] };
  if (c.kind === "device") {
    return { ...base, target: c.app, status: "bad", summary: `This code signs someone else's device in to your ${c.app}.`, facts: [`Scan it only if you are signing in to ${c.app} on your own computer. If someone sent it to you, they could read your chats and write as you.`, `If you already scanned it, open Linked devices in ${c.app} and sign the unknown device out.`] };
  }
  if (c.kind === "wifi") return { ...base, target: c.network, status: "info", summary: `This code joins the Wi-Fi network ${c.network || "with no name"}.`, facts: [] };
  if (c.kind === "call") return { ...base, target: c.number, status: "info", summary: `This code calls or texts ${c.number}.`, facts: [] };
  return { ...base, target: "", status: "info", summary: "This code holds plain text, not a payment or a link.", facts: [c.text] };
}
