import type { Config, Context } from "@netlify/functions";
import { blobReports } from "../../agent/blobstore.ts";
import { reports, type Kind } from "../../agent/reports.ts";
import { unseal } from "../../agent/seal.ts";
import { secret } from "../../agent/secret.ts";
import type { Shareable } from "../../agent/types.ts";
import { istDate } from "../../agent/deadlines.ts";

export interface Receipt { share: Shareable[]; kind: Kind }

/**
 * Saves what the person ticked. It takes only a receipt that the agent signed at the end of a real case
 * with a scam verdict, so nobody can report a number that the agent never checked.
 */
export default async (req: Request, context: Context) => {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return Response.json({ ok: false }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) return Response.json({ ok: false }, { status: 413 });
  const body = (await req.json().catch(() => null)) as { receipt?: unknown; picked?: unknown } | null;
  const receipt = typeof body?.receipt === "string" ? unseal<Receipt>(body.receipt, `${secret()}:receipt`) : null;
  const picked = Array.isArray(body?.picked) ? [...new Set(body.picked)].map((i) => receipt?.share[i as number]).filter((x): x is Shareable => !!x) : [];
  if (!receipt || !picked.length || !context.ip) return Response.json({ ok: false }, { status: 400 });
  try {
    const r = reports(blobReports(), secret());
    for (const item of picked) await r.share(item, receipt.kind, context.ip, istDate(Date.now()));
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("report not saved:", e instanceof Error ? e.name : "");
    return Response.json({ ok: false }, { status: 503 });
  }
};

export const config: Config = { path: "/api/report", method: "POST", rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ["ip", "domain"] } };
