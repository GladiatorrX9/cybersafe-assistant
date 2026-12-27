/** A scripted model and scripted lookups, so the whole loop can be tested without a key or a network. */
import type { Model, Turn, Content } from "../agent/model.ts";
import type { FetchLike } from "../agent/net.ts";

export interface Scripted {
  text?: string;
  calls?: [name: string, args: unknown][];
}

export function scripted(turns: Scripted[], seen: Content[][] = []): Model {
  let i = 0;
  return {
    async step({ history }): Promise<Turn> {
      seen.push(structuredClone(history));
      const t = turns[i++] ?? {};
      const calls = (t.calls ?? []).map(([name, args], k) => ({ id: `t${i}c${k}`, name, args }));
      return {
        text: t.text ?? "",
        calls,
        raw: { role: "model", parts: [...(t.text ? [{ text: t.text }] : []), ...calls.map((c) => ({ functionCall: { id: c.id, name: c.name, args: c.args as Record<string, unknown> } }))] },
        tokens: 0,
        model: "scripted",
      };
    },
  };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

export function lookups(o: { registered?: Record<string, string>; blocked?: string[]; listed?: string[]; down?: boolean; calls?: string[] } = {}): FetchLike {
  return async (url, init) => {
    o.calls?.push(`${init?.method ?? "GET"} ${url}`);
    if (o.down) throw new Error("offline");
    const u = new URL(url);
    if (u.hostname === "rdap.org") {
      const d = u.pathname.split("/").pop()!;
      const date = o.registered?.[d];
      return date ? json({ events: [{ eventAction: "registration", eventDate: date }] }) : json({}, 404);
    }
    const name = u.searchParams.get("name") ?? "";
    if (u.hostname === "dns.google") return json({ Answer: o.registered?.[name.split(".").slice(-2).join(".")] ? [{ type: 1, data: "203.0.113.9" }] : [] });
    if (u.hostname === "security.cloudflare-dns.com") return json({ Answer: o.blocked?.includes(name) ? [{ type: 1, data: "0.0.0.0" }] : [] });
    if (u.hostname === "phishunt.io") {
      const host = new URL(u.searchParams.get("url")!).hostname;
      const hit = o.listed?.includes(host) ?? false;
      if (host === "docs.google.com") return json({ known: { in_active_feed: false, previously_active: true, record: { verdict: "noise" } }, live_analysis: { allowlisted: true }, external_feeds: { openphish: true, phishtank: true, listed: true, listed_scope: "host", feeds_ok: true } });
      return json({ known: { in_active_feed: hit, previously_active: false }, external_feeds: { openphish: hit, phishtank: false, feeds_ok: true } });
    }
    if (u.hostname === "ifsc.razorpay.com") return json({ BANK: "HDFC Bank", BRANCH: "TULSIANI CHAMBERS", CITY: "MUMBAI", STATE: "MAHARASHTRA" });
    if (u.hostname === "bit.ly") return new Response(null, { status: 301, headers: { location: "https://evil-example.top/x" } });
    throw new Error(`unexpected host ${u.hostname}`);
  };
}
