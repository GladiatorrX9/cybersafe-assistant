import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { blobReports } from "../../agent/blobstore.ts";
import { istDate } from "../../agent/deadlines.ts";
import { reports, shareable, type Kind } from "../../agent/reports.ts";
import { secret } from "../../agent/secret.ts";
import { isBuiltIn } from "../../src/samples.ts";
import { AUDIO, MAX_AUDIO_BYTES } from "../../agent/audio.ts";
import { answerQuestions, newRun, run, type RunState } from "../../agent/loop.ts";
import { gemini, ModelError } from "../../agent/model.ts";
import { isSample, keepRecording } from "../../agent/recording.ts";
import { seal, unseal } from "../../agent/seal.ts";
import { MAX_CODE_LENGTH, MAX_CODES } from "../../agent/qr.ts";
import type { AgentEvent, Lang, Situation } from "../../agent/types.ts";

const env = (k: string) => Netlify.env.get(k) ?? "";
const MODELS = () => (env("GEMINI_MODELS") || "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash").split(",").map((s) => s.trim());

const MAX_TEXT = 6000;
const MAX_IMAGE = 2_000_000;
/** Written this way round, so nothing that isn't a known kind of recording gets through. */
const SOUND = new RegExp(`^data:(${[...new Set(Object.values(AUDIO))].join("|")});base64,([A-Za-z0-9+/=]+)$`);
const IMAGE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/** Counts new cases per day. It stores a number and nothing about the case. */
async function underDailyLimit(): Promise<boolean> {
  const limit = Number(env("DAILY_CASES") || 70);
  try {
    const store = getStore("limits");
    const key = `cases-${new Date().toISOString().slice(0, 10)}`;
    const n = Number((await store.get(key)) ?? 0);
    if (n >= limit) return false;
    await store.set(key, String(n + 1));
    return true;
  } catch {
    return true; // the counter is a courtesy to the free quota, so its failure must not block a victim
  }
}

export default async (req: Request, _context: Context) => {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("bad_request", "Open the app to use the agent.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 5_500_000) return fail("bad_request", "That is too large.", 413);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("bad_request", "The request could not be read.", 400);
  if (!env("GEMINI_API_KEY")) return fail("model", "The AI model is not set up yet.", 503);

  let state: RunState;
  if (typeof body.state === "string") {
    const restored = unseal<RunState>(body.state, secret());
    if (!restored) return fail("expired", "This case has expired. Please start again.", 400);
    state = restored;
    if (state.waiting) answerQuestions(state, (body.answers ?? {}) as Record<string, string>);
  } else {
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const img = typeof body.image === "string" ? body.image.match(IMAGE) : null;
    if (typeof body.image === "string" && body.image && (!img || img[2]!.length > MAX_IMAGE)) return fail("bad_request", "Please use a smaller PNG, JPEG or WebP picture.", 400);
    const snd = typeof body.audio === "string" ? body.audio.match(SOUND) : null;
    if (typeof body.audio === "string" && body.audio && (img || !snd || snd[2]!.length > (MAX_AUDIO_BYTES * 4) / 3 + 4)) return fail("bad_request", "Please use a shorter recording, on its own.", 400);
    if (text.length > MAX_TEXT) return fail("bad_request", `Please keep it under ${MAX_TEXT} characters.`, 400);
    if (text.length < 8 && !img && !snd) return fail("bad_request", "Paste the message or describe what happened.", 400);
    if (!(await underDailyLimit())) return fail("limit", "Today's free limit is used up.", 429);
    const lang: Lang = body.lang === "hi" || body.lang === "mr" ? body.lang : "en";
    const situation: Situation = body.situation === "paid" || body.situation === "shared" ? body.situation : "suspicious";
    const qr = (Array.isArray(body.qr) ? body.qr : []).filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= MAX_CODE_LENGTH).slice(0, MAX_CODES);
    state = newRun({ text, lang, situation, nowMs: Date.now(), ...(img ? { image: { mime: img[1]!, data: img[2]! }, qr } : {}), ...(snd ? { audio: { mime: snd[1]!, data: snd[2]! } } : {}) });
    if (!img && !snd && lang === "en" && isSample(text)) state.tape = { from: Date.now(), events: [] };
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: AgentEvent) => {
        if (state.tape && e.t !== "ask" && e.t !== "continue" && e.t !== "saved" && e.t !== "error") state.tape.events.push({ at: Date.now() - state.tape.from, e: structuredClone(e) });
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          abort.abort();
        }
      };
      let last = "";
      const checkpoint = () => {
        last = seal(state, secret());
        // A state that still carries a screenshot is too big to send after every step.
        emit({ t: "saved", ...(last.length < 300_000 ? { state: last } : {}) });
      };
      // The host cuts a request off at 30 seconds, so a slow turn is stopped before that and done again in the next one.
      let late = false;
      const kill = setTimeout(() => { late = true; abort.abort(); }, 26_000);
      try {
        const outcome = await run(state, { model: gemini(env("GEMINI_API_KEY"), MODELS()), fetcher: fetch, emit, budgetMs: 12_000, signal: abort.signal, checkpoint, seen: (kind, value) => reports(blobReports(), secret()).seen(kind, value, istDate(Date.now())) });
        if (outcome === "ask") emit({ t: "ask", questions: questionsOf(state), state: seal(state, secret()) });
        if (outcome === "done") {
          const share = isBuiltIn(state.file.text) ? [] : shareable(state.file);
          const kind = state.file.verdict?.category;
          if (share.length) emit({ t: "share", items: share, receipt: seal({ share, kind: (kind && kind !== "none" ? kind : "other") as Kind }, `${secret()}:receipt`) });
          await keepRecording(state);
        }
        if (outcome === "continue") emit({ t: "continue", state: seal(state, secret()) });
      } catch (e) {
        if (late && last) return emit({ t: "continue", state: last, rewind: true });
        const code = e instanceof ModelError ? e.code : "busy";
        // Log the kind of failure only. Case text never goes to the logs.
        console.error("agent stopped:", code, e instanceof Error ? e.name : "");
        // Work already done is not lost: the browser can resume from the last complete turn.
        emit({ t: "error", code, message: "", ...(state.turns > 0 ? { state: seal(state, secret()) } : {}) });
      } finally {
        clearTimeout(kill);
        controller.close();
      }
    },
    cancel: () => abort.abort(),
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
};

function questionsOf(s: RunState) {
  const args = s.waiting?.call.args as { questions: Extract<AgentEvent, { t: "ask" }>["questions"] };
  return args.questions;
}

function fail(code: Extract<AgentEvent, { t: "error" }>["code"], message: string, status: number) {
  return Response.json({ t: "error", code, message }, { status, headers: { "cache-control": "no-store" } });
}

export const config: Config = {
  path: "/api/agent",
  method: "POST",
  rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
