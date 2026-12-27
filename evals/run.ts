/** Runs the real agent, with the real model and real lookups, on every case. Uses about 5 model calls a case.
 *  GEMINI_API_KEY=... node evals/run.ts [case-id ...]
 *  or against a running site: SITE=https://cybersafe-assistant.netlify.app node evals/run.ts */
import { writeFileSync } from "node:fs";
import type { AgentEvent, CaseFile } from "../agent/types.ts";
import { answerQuestions, newRun, run } from "../agent/loop.ts";
import { gemini } from "../agent/model.ts";
import { fillTimes } from "../src/samples.ts";
import { CASES, type EvalCase } from "./cases.ts";

const only = process.argv.slice(2);
const site = process.env.SITE;
const models = (process.env.GEMINI_MODELS ?? "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash").split(",");

async function local(c: EvalCase, on: (e: AgentEvent) => void) {
  const s = newRun({ text: fillTimes(c.text), lang: c.lang, situation: c.situation, nowMs: Date.now() });
  const o = { model: gemini(process.env.GEMINI_API_KEY!, models), fetcher: fetch, emit: on, budgetMs: 180_000 };
  if ((await run(s, o)) === "ask") {
    answerQuestions(s, c.answers ?? {});
    await run(s, o);
  }
}

async function remote(c: EvalCase, on: (e: AgentEvent) => void) {
  let body: Record<string, unknown> | null = { text: fillTimes(c.text), lang: c.lang, situation: c.situation };
  for (let hop = 0; body && hop < 8; hop++) {
    const res = await fetch(`${site}/api/agent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const raw = await res.text();
    const events = (res.ok ? raw.split("\n\n").filter(Boolean).map((l) => JSON.parse(l.slice(6))) : [JSON.parse(raw)]) as AgentEvent[];
    body = null;
    for (const e of events) {
      on(e);
      if (e.t === "ask") body = { state: e.state, answers: c.answers ?? {} };
      if (e.t === "continue") body = { state: e.state };
    }
  }
}

const rows: Record<string, unknown>[] = [];
for (const c of CASES.filter((x) => !only.length || only.includes(x.id))) {
  const started = Date.now();
  let file: CaseFile | null = null;
  let caught = 0;
  let asked = false;
  let stop = "";
  try {
    await (site ? remote : local)(c, (e) => {
      if (e.t === "rejected") caught++;
      if (e.t === "ask") asked = true;
      if (e.t === "error") stop = e.code;
      if (e.t === "case" || e.t === "done") file = e.file;
    });
  } catch (e) {
    stop = e instanceof Error ? e.message : "error";
  }
  const f = file as CaseFile | null;
  const have = new Set(f?.drafts.map((d) => d.kind));
  const missing = (c.drafts ?? []).filter((d) => !have.has(d));
  const row = { id: c.id, verdict: f?.verdict?.level ?? "none", right: !!f?.verdict && c.right.includes(f.verdict.level), plan: f?.plan.length ?? 0, missing: missing.join(" "), caught, asked, seconds: Math.round((Date.now() - started) / 1000), stop };
  rows.push(row);
  console.log(JSON.stringify(row));
}
console.log(`${rows.filter((r) => r.right).length} of ${rows.length} verdicts right`);
writeFileSync("evals/results.json", JSON.stringify({ at: new Date().toISOString(), models, rows }, null, 2));
