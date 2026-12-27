/** The checks the agent can run. Each returns what was found, and says so when it could not look. */
import type { CheckResult, CheckStatus } from "./types.ts";
import { dnsPlain, dnsSecurity, expandShort, ifscLookup, registration, scamLists, SHORTENERS, type FetchLike } from "./net.ts";

const RANK: Record<CheckStatus, number> = { bad: 4, warn: 3, failed: 2, info: 1, good: 0 };
const worst = (a: CheckStatus, b: CheckStatus) => (RANK[a] >= RANK[b] ? a : b);

/* ---------- links ---------- */

const TWO_PART = ["co.in", "net.in", "org.in", "gov.in", "nic.in", "ac.in", "edu.in", "res.in", "firm.in", "gen.in", "ind.in", "bank.in", "fin.in", "co.uk", "com.au", "co.za"];

export function registrable(host: string): string {
  const parts = host.split(".");
  const two = parts.slice(-2).join(".");
  return TWO_PART.includes(two) ? parts.slice(-3).join(".") : two;
}

/** Names scammers borrow, with the addresses that really belong to them. */
const BRANDS: { name: string; words: string[]; own: string[] }[] = [
  { name: "State Bank of India", words: ["sbi", "yono", "statebank"], own: ["sbi.bank.in", "sbi.co.in", "onlinesbi.sbi", "sbicard.com"] },
  { name: "HDFC Bank", words: ["hdfc"], own: ["hdfc.bank.in", "hdfcbank.com"] },
  { name: "ICICI Bank", words: ["icici"], own: ["icici.bank.in", "icicibank.com"] },
  { name: "Axis Bank", words: ["axisbank", "axis-bank"], own: ["axis.bank.in", "axisbank.com"] },
  { name: "Punjab National Bank", words: ["pnb"], own: ["pnb.bank.in", "pnbindia.in"] },
  { name: "Kotak Mahindra Bank", words: ["kotak"], own: ["kotak.bank.in", "kotak.com"] },
  { name: "Bank of Baroda", words: ["bankofbaroda", "bobworld"], own: ["bankofbaroda.bank.in", "bankofbaroda.in"] },
  { name: "Canara Bank", words: ["canara"], own: ["canarabank.bank.in", "canarabank.com"] },
  { name: "RBI", words: ["rbi"], own: ["rbi.org.in"] },
  { name: "the tax department", words: ["incometax", "itrefund", "taxrefund"], own: ["incometax.gov.in"] },
  { name: "the RTO or e-Challan service", words: ["echallan", "parivahan", "rtochallan"], own: ["parivahan.gov.in"] },
  { name: "Paytm", words: ["paytm"], own: ["paytm.com", "paytm.me", "paytmbank.com"] },
  { name: "PhonePe", words: ["phonepe"], own: ["phonepe.com"] },
  { name: "India Post", words: ["indiapost", "speedpost"], own: ["indiapost.gov.in"] },
  { name: "Amazon", words: ["amazon"], own: ["amazon.in", "amazon.com", "amazon.jobs"] },
  { name: "Flipkart", words: ["flipkart"], own: ["flipkart.com"] },
  { name: "the electricity board", words: ["electricity", "bijli", "msedcl", "mahadiscom"], own: ["mahadiscom.in"] },
];

const LOOKALIKE: Record<string, string> = { "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b" };
const deleet = (s: string) => s.replace(/[0134578]/g, (c) => LOOKALIKE[c] ?? c);

export function borrowedBrand(host: string): { name: string; own: string } | null {
  const labels = host.split(/[.-]/);
  const flat = labels.join("");
  for (const b of BRANDS) {
    if (b.own.some((o) => host === o || host.endsWith("." + o))) return null;
    const hit = b.words.some((w) => {
      const word = w.replace(/-/g, "");
      if (word.length <= 3) return labels.some((l) => l === word || deleet(l) === word || new RegExp(`^${word}(kyc|bank|card|yono|care|rewards?|online|update|verify)`).test(l));
      return flat.includes(word) || deleet(flat).includes(word);
    });
    if (hit) return { name: b.name, own: b.own[0]! };
  }
  return null;
}

const HOST_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;
const days = (from: Date, now: Date) => Math.max(0, Math.floor((now.getTime() - from.getTime()) / 86_400_000));

export async function inspectLink(raw: string, fetcher: FetchLike, now = new Date()): Promise<CheckResult> {
  const facts: string[] = [];
  let status: CheckStatus = "info";
  let url: URL;
  try {
    url = new URL(/^https?:/i.test(raw) ? raw : `http://${raw}`);
  } catch {
    return { tool: "inspect_link", target: raw.slice(0, 80), status: "failed", summary: "This is not an address I can read.", facts };
  }
  let host = url.hostname.toLowerCase().replace(/\.$/, "");
  const target = host;
  let big = false;
  const done = (summary: string): CheckResult => ({ tool: "inspect_link", target, status, summary, facts, ...(big ? { shared: true } : {}) });

  if (/^[\d.]+$/.test(host) || host.startsWith("[")) {
    status = "bad";
    facts.push("The link uses a bare number address in place of a website name.");
    return done("The link points to a bare number address. Real banks and offices don't send these.");
  }
  if (!HOST_RE.test(host)) return ((status = "failed"), done("This is not a website name I can look up."));

  if (url.username) {
    status = "bad";
    facts.push("The address has text before an @ sign, a trick that hides the real site.");
  }
  if (/\.apk$/i.test(url.pathname)) {
    status = "bad";
    facts.push("The link downloads an Android app file (APK) from outside the app store.");
  }

  if (SHORTENERS.has(host)) {
    status = worst(status, "warn");
    facts.push(`${host} is a link shortener, so the message hides where it goes.`);
    try {
      const next = await expandShort(fetcher, url);
      const to = next ? new URL(next) : null;
      if (to && HOST_RE.test(to.hostname)) {
        host = to.hostname.toLowerCase();
        facts.push(`It leads to ${host}. I read this from the shortener without opening the site.`);
      } else facts.push("The shortener did not say where it leads. The link may already be switched off.");
    } catch {
      facts.push("I could not ask the shortener where it leads.");
    }
    if (SHORTENERS.has(host)) return done("A shortened link that hides where it goes.");
  }

  if (host.endsWith(".example")) {
    return done("This is a made-up practice address, so there is nothing to look up.");
  }
  if (host.endsWith(".bank.in")) {
    status = worst(status, "good");
    if (status === "info") status = "good";
    facts.push("Only banks can register a .bank.in address.");
  } else if (host.endsWith(".gov.in") || host.endsWith(".nic.in")) {
    if (status === "info") status = "good";
    facts.push("Only government bodies can register this kind of address.");
  }
  const real = BRANDS.find((b) => b.own.some((o) => host === o || host.endsWith("." + o)));
  if (real && status === "info") {
    status = "good";
    facts.push(`This is the real address of ${real.name}.`);
  }
  if (host.split(".").some((l) => l.startsWith("xn--"))) {
    status = "bad";
    facts.push("The name uses look-alike letters from another alphabet.");
  }
  const brand = status === "good" ? null : borrowedBrand(host);
  if (brand) {
    status = "bad";
    facts.push(`It uses the name of ${brand.name}, but the real site is ${brand.own}.`);
  }

  const domain = registrable(host);
  const [reg, plain, safe, lists] = await Promise.allSettled([registration(fetcher, domain), dnsPlain(fetcher, host), dnsSecurity(fetcher, host), scamLists(fetcher, host)]);
  let ran = 0;
  if (reg.status === "fulfilled") {
    ran++;
    if (!reg.value) {
      status = worst(status, "warn");
      facts.push(`No registration record for ${domain} right now. Scam sites are often taken down or never went live.`);
    } else if (reg.value.created) {
      const age = days(reg.value.created, now);
      facts.push(`${domain} was registered ${age} days ago (${reg.value.created.toISOString().slice(0, 10)}).`);
      if (age < 30) status = worst(status, "bad");
      else if (age < 180) status = worst(status, "warn");
    } else facts.push(`${domain} is registered, but the registry does not give a date.`);
  } else facts.push("The registration lookup did not answer, so I don't know how old the site is.");

  if (safe.status === "fulfilled") {
    ran++;
    if (safe.value.blocked) {
      status = "bad";
      facts.push("Cloudflare's security filter blocks this address as malware or phishing.");
    } else facts.push("It is not on Cloudflare's malware and phishing filter at the moment.");
  } else facts.push("The phishing filter did not answer.");
  if (plain.status === "fulfilled") {
    ran++;
    facts.push(plain.value.resolves ? "The site is online now." : "The address does not lead to any server now.");
  }

  if (lists.status === "fulfilled") {
    ran++;
    const { on, before, shared, big: large, complete } = lists.value;
    big = large;
    // A list entry is a report and can be wrong, so it warns and leaves the verdict to all the evidence together.
    if (on.length) {
      if (status !== "good") status = worst(status, "warn");
      facts.push(`It is on ${on.length === 1 ? "a public list" : "public lists"} of suspected phishing sites: ${on.join(", ")}.`);
    } else if (before) {
      if (status !== "good") status = worst(status, "warn");
      facts.push("It was on phishunt.io's public list of suspected phishing sites before.");
    } else if (shared) {
      facts.push("Public phishing lists hold some bad pages on this large site. Anyone can put a page there, so look at who sent you the link.");
    } else facts.push(`It is not on the public phishing lists I could reach${complete ? "" : ", and one of them did not answer"}. New scam sites take time to be listed, so this does not make it safe.`);
  } else facts.push("The public phishing lists did not answer, so I could not compare it with them.");

  if (!ran && status === "info") return ((status = "failed"), done("None of the lookups answered, so I could not check this link."));
  const summary =
    brand ? `Pretends to be ${brand.name}. The real address is ${brand.own}.`
    : status === "bad" ? "This link has strong signs of a scam."
    : status === "warn" ? "This link needs care."
    : status === "good" ? (real ? `This is the real address of ${real.name}.` : "This address belongs to an official body.")
    : "Nothing wrong showed up, which does not prove it is safe.";
  return done(summary);
}

/* ---------- UPI IDs ---------- */

const HANDLES: Record<string, string> = {
  ybl: "PhonePe", ibl: "PhonePe", axl: "PhonePe",
  okaxis: "Google Pay", okhdfcbank: "Google Pay", okicici: "Google Pay", oksbi: "Google Pay",
  paytm: "Paytm", ptyes: "Paytm", ptaxis: "Paytm", pthdfc: "Paytm", ptsbi: "Paytm",
  apl: "Amazon Pay", yapl: "Amazon Pay", rapl: "Amazon Pay",
  upi: "BHIM", sbi: "SBI", hdfcbank: "HDFC Bank", icici: "ICICI Bank", axisbank: "Axis Bank", kotak: "Kotak", superyes: "super.money", naviaxis: "Navi", waicici: "WhatsApp", waaxis: "WhatsApp",
};
const OFFICIAL_WORDS = /(?:^|[._-])(rbi|cbi|ed|ncb|police|customs|court|supremecourt|incometax|govt?|trai|cyber(?:cell|crime)?|kyc|refund|safe|custody|verification|clearance|escrow)(?=$|[._-]|\d)/i;

export function checkUpi(vpa: string, claimed: string): CheckResult {
  const facts: string[] = [];
  let status: CheckStatus = "info";
  const [name = "", handle = ""] = vpa.toLowerCase().split("@");
  const app = HANDLES[handle];
  if (handle.startsWith("valid")) {
    status = "good";
    facts.push("'@valid' IDs are given to SEBI-registered brokers and funds. Confirm the exact ID on SEBI Check.");
  } else if (app) facts.push(`@${handle} is an ordinary ${app} ending that any person can get.`);
  else facts.push(`I don't recognise the ending @${handle}. New ones appear often, so this alone proves nothing.`);

  const word = name.match(OFFICIAL_WORDS)?.[1];
  if (word) {
    status = "bad";
    facts.push(`The ID contains '${word}'. Anyone can choose the words in a UPI ID, and officials don't collect fines or 'safe custody' money this way.`);
  }
  if (/police|cbi|\bed\b|customs|court|rbi|reserve bank|government|govt|income tax|officer|trai/i.test(claimed)) {
    status = "bad";
    facts.push("Police, courts and RBI don't take payments to a personal UPI ID.");
  } else if (/broker|mutual fund|trading|invest|demat|ipo|securities/i.test(claimed) && !handle.startsWith("valid")) {
    status = worst(status, "warn");
    facts.push("A registered broker or fund can give you an '@valid' UPI ID. This one is not that kind.");
  }
  facts.push("There is no public lookup for who owns a UPI ID. Your UPI app shows the name before you pay.");
  return {
    tool: "check_upi_id",
    target: vpa,
    status,
    summary: status === "bad" ? "This UPI ID dresses up as an official one." : status === "good" ? "This is the kind of ID registered brokers use." : status === "warn" ? "Not the kind of ID a registered broker uses." : "An ordinary UPI ID. The ID alone can't show who is behind it.",
    facts,
  };
}

/* ---------- phone numbers ---------- */

const COUNTRIES: [string, string][] = [
  ["92", "Pakistan"], ["880", "Bangladesh"], ["855", "Cambodia"], ["95", "Myanmar"], ["856", "Laos"], ["84", "Vietnam"], ["62", "Indonesia"], ["60", "Malaysia"],
  ["63", "the Philippines"], ["971", "the UAE"], ["977", "Nepal"], ["94", "Sri Lanka"], ["44", "the United Kingdom"], ["86", "China"], ["852", "Hong Kong"], ["66", "Thailand"],
  ["234", "Nigeria"], ["254", "Kenya"], ["1", "the US or Canada"],
];

export function checkPhone(raw: string, claimed: string): CheckResult {
  const facts: string[] = [];
  let status: CheckStatus = "info";
  const plus = raw.trim().startsWith("+");
  let d = raw.replace(/\D/g, "");
  const official = /police|cbi|\bed\b|enforcement|customs|court|judge|rbi|reserve bank|trai|government|govt|telecom|income tax|officer|ncb|narcotics|cyber|courier|fedex/i.test(claimed);
  const bank = /bank|credit card|loan|kyc|insurance|nbfc/i.test(claimed) && !official;
  let kind = "";

  if (plus && !d.startsWith("91")) {
    const c = COUNTRIES.find(([code]) => d.startsWith(code));
    kind = c ? `a number from ${c[1]}` : "a foreign number";
    facts.push(`The number is ${kind}, not an Indian one.`);
    status = official || bank ? "bad" : "warn";
    if (official) facts.push("Indian police, courts and government offices don't call from foreign numbers.");
  } else {
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    if (/^160[01]/.test(d)) {
      kind = d.startsWith("1601") ? "a 1601 number, kept for utilities and couriers" : "a 1600 number, kept for banks, lenders and other financial firms";
      status = "good";
      facts.push(`It is ${kind}. Caller ID can still be faked, so never share an OTP on any call.`);
    } else if (d.startsWith("140")) {
      kind = "a 140 number, used for promotional calls";
      facts.push(`It is ${kind}.`);
    } else if (/^1(?:800|860)/.test(d)) {
      kind = "a toll-free or shared-cost number";
      facts.push(`It is ${kind}. Compare it with the number on the company's own website.`);
    } else if (/^[6-9]\d{9}$/.test(d)) {
      kind = "an ordinary Indian mobile number";
      facts.push(`It is ${kind}.`);
      if (bank) {
        status = "warn";
        facts.push("Banks were told to make service calls from 1600 numbers from 2026.");
      }
      if (official) {
        status = "warn";
        facts.push("An official who calls from a personal mobile can be checked by ringing the office's published number.");
      }
    } else {
      kind = "not a complete Indian number";
      status = "warn";
      facts.push("The number is not a complete, valid Indian number.");
    }
  }
  facts.push("There is no public lookup for who owns a number.");
  return {
    tool: "check_phone_number",
    target: raw,
    status,
    summary: status === "bad" ? `The caller claims to be Indian officials or a bank, but this is ${kind}.` : status === "good" ? `This is ${kind}.` : `This is ${kind}. The number alone can't settle it.`,
    facts,
  };
}

/* ---------- SMS sender names ---------- */

const SUFFIX: Record<string, string> = { S: "a service message", T: "a transaction message", G: "a government message", P: "a promotional message" };

export function checkSender(header: string, claimed: string): CheckResult {
  const facts: string[] = [];
  const h = header.toUpperCase();
  const m = h.match(/^([A-Z]{2})-([A-Z0-9]{3,8})(?:-([PSTG]))?$/);
  let status: CheckStatus = "info";
  if (!m) {
    return {
      tool: "check_sms_sender", target: header, status: "warn", summary: "This is not a registered business sender name.",
      facts: ["Business SMS in India come from a short registered name such as XX-ABCDEF-S, not from a phone number."],
    };
  }
  const suffix = m[3];
  if (suffix) {
    facts.push(`The ending -${suffix} marks ${SUFFIX[suffix]}.`);
    if (suffix === "P" && /bank|kyc|account|block|police|court|govt/i.test(claimed)) {
      status = "warn";
      facts.push("A real account alert would not come as a promotional message.");
    }
  } else {
    status = "warn";
    facts.push("The letter that marks the kind of message is missing. Older messages don't have it.");
  }
  facts.push("A proper sender name is a good sign, but it does not prove the message is honest.");
  return { tool: "check_sms_sender", target: header, status, summary: status === "warn" ? "The sender name doesn't fit what the message says it is." : `A registered sender name, marked as ${SUFFIX[suffix!]}.`, facts };
}

/* ---------- bank branch codes ---------- */

export async function checkIfsc(ifsc: string, fetcher: FetchLike): Promise<CheckResult> {
  const code = ifsc.toUpperCase();
  const base = { tool: "lookup_ifsc", target: code };
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) return { ...base, status: "warn", summary: "This is not a valid bank branch code.", facts: ["An IFSC has 4 letters, a zero and 6 more characters."] };
  try {
    const hit = await ifscLookup(fetcher, code);
    if (!hit) return { ...base, status: "warn", summary: "No bank branch has this code.", facts: ["The branch list has no such IFSC."] };
    return {
      ...base, status: "info", summary: `${hit.bank}, ${hit.branch}, ${hit.city}.`,
      facts: [`The receiving account is at ${hit.bank}, ${hit.branch}, ${hit.city}, ${hit.state}.`, "Tell 1930 this bank's name, so they can ask it to hold the money."],
    };
  } catch {
    return { ...base, status: "failed", summary: "The branch lookup did not answer.", facts: ["The code has the right shape, but I could not look up the branch."] };
  }
}
