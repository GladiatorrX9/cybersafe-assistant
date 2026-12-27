/**
 * Outbound lookups. The agent never opens a suspicious link.
 * It only talks to the fixed services below, and only sends them a host name or an IFSC code.
 */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const MAX_BYTES = 200_000;

async function getJson(fetcher: FetchLike, url: string, headers: Record<string, string> = {}, ms = 6000): Promise<{ status: number; body: any }> {
  const res = await fetcher(url, { headers: { accept: "application/json", ...headers }, signal: AbortSignal.timeout(ms) });
  const text = (await res.text()).slice(0, MAX_BYTES);
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* the caller treats a missing body as "could not check" */
  }
  return { status: res.status, body };
}

export interface DnsAnswer {
  resolves: boolean;
  addresses: string[];
}

export async function dnsPlain(fetcher: FetchLike, host: string): Promise<DnsAnswer> {
  const { status, body } = await getJson(fetcher, `https://dns.google/resolve?name=${encodeURIComponent(host)}&type=A`);
  if (status !== 200 || !body) throw new Error("dns");
  const addresses = (body.Answer ?? []).filter((a: any) => a.type === 1).map((a: any) => String(a.data));
  return { resolves: addresses.length > 0, addresses };
}

/** Cloudflare's security resolver answers 0.0.0.0 for names on its malware and phishing lists. */
export async function dnsSecurity(fetcher: FetchLike, host: string): Promise<DnsAnswer & { blocked: boolean }> {
  const { status, body } = await getJson(fetcher, `https://security.cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, {
    accept: "application/dns-json",
  });
  if (status !== 200 || !body) throw new Error("dns");
  const addresses = (body.Answer ?? []).filter((a: any) => a.type === 1).map((a: any) => String(a.data));
  return { resolves: addresses.length > 0, addresses, blocked: addresses.includes("0.0.0.0") };
}

/** Domain registration record. Returns null when the registry has no such domain. */
export async function registration(fetcher: FetchLike, domain: string): Promise<{ created: Date | null; registrar: string } | null> {
  const { status, body } = await getJson(fetcher, `https://rdap.org/domain/${encodeURIComponent(domain)}`, { accept: "application/rdap+json" }, 7000);
  if (status === 404) return null;
  if (status !== 200 || !body) throw new Error("rdap");
  const created = (body.events ?? []).find((e: any) => e.eventAction === "registration")?.eventDate;
  const date = created ? new Date(created) : null;
  const registrar = (body.entities ?? []).find((e: any) => (e.roles ?? []).includes("registrar"));
  const name = registrar?.vcardArray?.[1]?.find((v: any) => v[0] === "fn")?.[3];
  return { created: date && !Number.isNaN(date.getTime()) ? date : null, registrar: String(name ?? "").replace(/[^\w .,&()-]/g, "").slice(0, 60) };
}

export async function ifscLookup(fetcher: FetchLike, ifsc: string): Promise<{ bank: string; branch: string; city: string; state: string } | null> {
  const { status, body } = await getJson(fetcher, `https://ifsc.razorpay.com/${encodeURIComponent(ifsc)}`);
  if (status === 404) return null;
  if (status !== 200 || !body?.BANK) throw new Error("ifsc");
  const clean = (v: unknown) => String(v ?? "").replace(/[^\w .,&()/-]/g, "").slice(0, 80);
  return { bank: clean(body.BANK), branch: clean(body.BRANCH), city: clean(body.CITY), state: clean(body.STATE) };
}

export const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.ly", "cutt.ly", "rb.gy", "is.gd", "shorturl.at", "t.co", "goo.gl", "ow.ly", "tiny.cc", "surl.li"]);

/** Asks a known shortener where a link goes, without following it. */
export async function expandShort(fetcher: FetchLike, url: URL): Promise<string | null> {
  if (!SHORTENERS.has(url.hostname)) return null;
  const res = await fetcher(`https://${url.hostname}${url.pathname}`, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(5000) });
  return res.headers.get("location");
}

/**
 * Asks phishunt.io whether an address is on the public lists of suspected phishing sites: its own, OpenPhish or PhishTank.
 * Its data is CC0 and needs no account. Only the host name is sent, never the rest of the link.
 * Its guesses about a link's shape are left out, because a list entry is something that was seen and a guess is not.
 */
export async function scamLists(fetcher: FetchLike, host: string): Promise<{ on: string[]; before: boolean; shared: boolean; big: boolean; complete: boolean }> {
  const { status, body } = await getJson(fetcher, `https://phishunt.io/api/v1/analyze?url=${encodeURIComponent(`https://${host}/`)}`);
  if (status !== 200 || typeof body?.known?.in_active_feed !== "boolean") throw new Error("lists");
  const other = body.external_feeds ?? {};
  // Lists also hold single bad pages on big, honest sites such as docs.google.com. That says nothing about the site.
  const big = body.live_analysis?.allowlisted === true;
  const here = !big && (!other.listed_scope || other.listed_scope === "host");
  const on = [...(!big && body.known.in_active_feed ? ["phishunt.io"] : []), ...(here && other.openphish === true ? ["OpenPhish"] : []), ...(here && other.phishtank === true ? ["PhishTank"] : [])];
  const before = !big && body.known.previously_active === true && body.known.record?.verdict !== "noise";
  return { on, before, shared: big && other.listed === true, big, complete: other.feeds_ok === true };
}
