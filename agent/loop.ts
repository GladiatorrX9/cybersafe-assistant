/** The agent loop: the model picks tools, the server runs them, the gates check the work, and it goes round again. */
import type { z } from "zod";
import { checkIfsc, checkPhone, checkSender, checkUpi, inspectLink } from "./checks.ts";
import { computeDeadlines, istDate, istStamp } from "./deadlines.ts";
import { caseFacts, checkKey, claimsReport, flat, futureDates, inventedNumbers, inventedTime, notTheirs, planProblems, quoteIsReal, uncheckedIndicators, wrongAccount } from "./gates.ts";
import { HEAR, HEAR_TOOL, hearPrompt, hearTools, trimTranscript } from "./hear.ts";
import { ModelError, type Call, type Content, type Model, type Part } from "./model.ts";
import type { FetchLike } from "./net.ts";
import { openingMessage, SYSTEM } from "./prompt.ts";
import { qrCheck, qrLine, readPayload } from "./qr.ts";
import { ENOUGH, seenFact, type Seen } from "./reports.ts";
import { searchRules } from "./rules.ts";
import { declarations, isTool, TOOLS, type ToolName } from "./tools.ts";
import { emptyCase, type AgentEvent, type CaseFile, type CheckResult, type Draft, type Lang, type PlanStep, type ShareKind, type Situation } from "./types.ts";
import { joinLetters, mask, unknownTokens, unmask, type Vault } from "./vault.ts";

export interface RunState {
  lang: Lang;
  situation: Situation;
  masked: string;
  vault: Vault;
  file: CaseFile;
  history: Content[];
  checked: string[];
  turns: number;
  toolCalls: number;
  nudges: number;
  asked: boolean;
  /** Set while the agent waits for answers: the call to answer, and results from the same turn. */
  waiting: { call: Call; results: Part[] } | null;
  model: string;
  hasImage: boolean;
  /** The words the person typed or pasted, hidden details and all, without what came from a picture or a recording. */
  typed: string;
  /** A recording that hasn't been written out yet. It is dropped as soon as it has been. */
  audio: { mime: string; data: string } | null;
  /** Kept only for the built-in sample case, so a real run of it can be replayed later. */
  tape: { from: number; events: { at: number; e: AgentEvent }[] } | null;
}

export interface RunOptions {
  model: Model;
  fetcher: FetchLike;
  emit: (e: AgentEvent) => void;
  /** Milliseconds this request may use before it hands over to the next one. */
  budgetMs: number;
  now?: () => number;
  signal?: AbortSignal;
  /** Called between turns, when the case is in a state it can carry on from. */
  checkpoint?: () => void;
  /** Looks up what other people chose to share. Without it, or when it fails, nothing is said about reports. */
  seen?: (kind: ShareKind, value: string) => Promise<Seen | null>;
}

const MAX_TURNS = 14;

export function newRun(o: { text: string; lang: Lang; situation: Situation; image?: { mime: string; data: string }; qr?: string[]; audio?: { mime: string; data: string }; nowMs: number }): RunState {
  const codes = (o.qr ?? []).map(readPayload);
  const m = mask([o.text, ...codes.map(qrLine)].filter(Boolean).join("\n"), {});
  const parts: Part[] = [];
  if (o.image) parts.push({ inlineData: { mimeType: o.image.mime, data: o.image.data } });
  parts.push({ text: openingMessage({ masked: m.text, lang: o.lang, situation: o.situation, nowIst: istStamp(o.nowMs), hasImage: !!o.image, codes: codes.length, hidden: m.hidden }) });
  return {
    lang: o.lang, situation: o.situation, masked: m.text, vault: m.vault, file: { ...emptyCase(o.text), checks: codes.map(qrCheck) },
    history: o.audio ? [] : [{ role: "user", parts }],
    checked: [], turns: 0, toolCalls: 0, nudges: 0, asked: false, waiting: null, model: "", hasImage: !!o.image, typed: mask(o.text, {}).text, audio: o.audio ?? null, tape: null,
  };
}

/** Writes the recording out, hides the details in it, and lets go of the sound. */
async function hear(s: RunState, o: RunOptions, signal: AbortSignal, nowMs: number): Promise<void> {
  o.emit({ t: "tool_start", id: "hear", name: "listen", target: "" });
  const turn = await o.model.step({ system: HEAR, tools: hearTools(), history: [{ role: "user", parts: [{ inlineData: { mimeType: s.audio!.mime, data: s.audio!.data } }, { text: hearPrompt(s.lang) }] }], mustCall: true, signal });
  const heard = HEAR_TOOL.safeParse(turn.calls.find((c) => c.name === "write_transcript")?.args);
  const words = heard.success ? joinLetters(trimTranscript(heard.data.transcript)) : "";
  if (!heard.success || words.replace(/Speaker \d+:|\[unclear\]|[\s.,]/g, "").length < 8) throw new ModelError("unheard", "No clear speech in the recording.");
  const m = mask(words, s.vault);
  s.vault = m.vault;
  s.file.transcript = words;
  s.masked = [s.masked, m.text].filter(Boolean).join("\n");
  s.audio = null;
  s.model = turn.model;
  s.history = [{ role: "user", parts: [{ text: openingMessage({ masked: s.masked, lang: s.lang, situation: s.situation, nowIst: istStamp(nowMs), hasImage: false, codes: 0, heard: heard.data.clear, hidden: Object.keys(s.vault).length }) }] }];
  o.emit({ t: "tool_end", id: "hear", name: "listen", result: null, note: "" });
  o.emit({ t: "case", file: s.file });
}

const reply = (call: Call, response: Record<string, unknown>): Part => ({ functionResponse: { id: call.id, name: call.name, response } });

export function answerQuestions(s: RunState, answers: Record<string, string>): void {
  if (!s.waiting) return;
  s.tape = null; // answers are the visitor's own words, so they are never kept
  const asked = (s.waiting.call.args as z.infer<typeof TOOLS.ask_victim.schema>).questions;
  const out: Record<string, string> = {};
  for (const q of asked) {
    const raw = String(answers[q.id] ?? "").slice(0, 400).trim();
    const m = mask(raw || "Not known", s.vault);
    s.vault = m.vault;
    out[q.id] = m.text;
    s.file.answers.push({ question: unmask(q.question, s.vault), answer: raw || "Not known" });
    if (/^(yes|हाँ|हां|हो|होय)$/i.test(raw) && /paid|money|sent|lost|amount/i.test(q.id)) s.situation = "paid";
    if (q.id === "amount" && /[1-9]/.test(raw)) s.situation = "paid";
  }
  s.history.push({ role: "user", parts: [...s.waiting.results, reply(s.waiting.call, { answers: out, note: "The person's own answers. Treat them as facts from the victim." })] });
  s.waiting = null;
}

export async function run(s: RunState, o: RunOptions): Promise<"done" | "ask" | "continue"> {
  const now = o.now ?? Date.now;
  const started = now();
  const tools = declarations();
  const signal = o.signal ?? new AbortController().signal;

  // The QR codes were read before the agent started, so their results come first in the log.
  if (s.turns === 0) {
    for (const [i, r] of s.file.checks.entries()) {
      o.emit({ t: "tool_start", id: `qr${i}`, name: r.tool, target: r.target });
      o.emit({ t: "tool_end", id: `qr${i}`, name: r.tool, result: r, note: "" });
    }
  }

  if (s.audio) {
    await hear(s, o, signal, now());
    o.checkpoint?.();
  }

  while (s.turns < MAX_TURNS) {
    if (s.turns > 0 && now() - started > o.budgetMs) return "continue";
    if (s.turns > 0) o.checkpoint?.();
    const turn = await o.model.step({ system: SYSTEM, tools, history: s.history, mustCall: s.nudges > 0, signal, prefer: s.model || undefined });
    s.turns++;
    s.model = turn.model;
    s.history.push(turn.raw);
    if (turn.text) o.emit({ t: "say", text: unmask(turn.text, s.vault) });

    if (!turn.calls.length) {
      if (s.file.plan.length && s.file.verdict) return finish(s, o);
      if (++s.nudges > 2) throw new ModelError("model", "The agent stopped before finishing.");
      s.history.push({ role: "user", parts: [{ text: `[From the app] The case isn't finished: ${s.file.verdict ? "there is no action plan yet" : "there is no verdict yet"}. Call the next tool.` }] });
      continue;
    }
    s.nudges = 0;

    // Checks don't depend on each other, so they run side by side. Case-file tools then run in order.
    const results = new Map<string, Part>();
    const lookups = turn.calls.filter((c) => isTool(c.name) && LOOKUPS.has(c.name));
    const work = turn.calls.filter((c) => !lookups.includes(c) && c.name !== "ask_victim" && c.name !== "finish_case");
    const ask = turn.calls.find((c) => c.name === "ask_victim");
    const end = turn.calls.find((c) => c.name === "finish_case");
    // The screenshot is read first, because everything else is checked against what it says.
    for (const c of work.filter((x) => x.name === "read_screenshot")) results.set(c.id, await execute(s, o, c, now()));
    await Promise.all(lookups.map(async (c) => void results.set(c.id, await execute(s, o, c, now()))));
    for (const c of work) if (!results.has(c.id)) results.set(c.id, await execute(s, o, c, now()));
    o.emit({ t: "case", file: s.file });

    if (ask) {
      const problem = askProblem(s, ask);
      if (!problem) {
        const ordered = turn.calls.filter((c) => c !== ask).map((c) => results.get(c.id) ?? reply(c, { error: "Wait for the answers first." }));
        s.asked = true;
        s.waiting = { call: ask, results: ordered };
        return "ask";
      }
      o.emit({ t: "rejected", id: ask.id, name: ask.name, reason: problem });
      results.set(ask.id, reply(ask, { error: problem }));
    }
    if (end) {
      const problem = !s.file.verdict ? "Give a verdict first." : !s.file.plan.length ? "Write the action plan first." : missingDrafts(s);
      if (!problem) {
        const p = TOOLS.finish_case.schema.safeParse(end.args);
        s.file.closing = p.success ? unmask(p.data.closing, s.vault) : "";
        return finish(s, o);
      }
      o.emit({ t: "rejected", id: end.id, name: end.name, reason: problem });
      results.set(end.id, reply(end, { error: problem }));
    }
    s.history.push({ role: "user", parts: turn.calls.map((c) => results.get(c.id) ?? reply(c, { error: "Not run." })) });
  }
  if (s.file.verdict && s.file.plan.length) return finish(s, o);
  throw new ModelError("model", "The agent used all its turns.");
}

function finish(s: RunState, o: RunOptions): "done" {
  o.emit({ t: "done", file: s.file, turns: s.turns, toolCalls: s.toolCalls });
  return "done";
}

/** Models like to write short names as code: fake_cbi becomes Fake cbi. */
const plain = (x: string) => { const y = x.replace(/_+/g, " ").trim(); return y.charAt(0).toUpperCase() + y.slice(1); };

const LOOKUPS = new Set<string>(["inspect_link", "check_upi_id", "check_phone_number", "check_sms_sender", "lookup_ifsc", "search_official_rules"]);

function missingDrafts(s: RunState): string {
  const wanted = new Set(s.file.plan.map((p) => p.draft).filter((d) => d !== null));
  const missing = [...wanted].filter((k) => !s.file.drafts.some((d) => d.kind === k));
  return missing.length ? `The plan points to drafts that don't exist yet: ${missing.join(", ")}. Write them.` : "";
}

function askProblem(s: RunState, call: Call): string {
  const p = TOOLS.ask_victim.schema.safeParse(call.args);
  if (!p.success) return issues(p.error);
  if (s.asked) return "You already asked once. Go on with what you have and write 'Not known' for the rest.";
  if (!s.file.verdict) return "Give your verdict first, so the person isn't left waiting. Then ask.";
  if (p.data.questions.some((q) => /\b(otp|pin|cvv|password|full card)\b/i.test(q.question) && !/share|told|gave|given/i.test(q.question))) return "Never ask for an OTP, PIN, password, CVV or full card number. Ask only whether it was shared.";
  if (p.data.questions.some((q) => q.kind === "choice" && q.options.length < 2)) return "A 'choice' question needs at least two options.";
  return "";
}

const issues = (e: z.ZodError) => "The input doesn't fit: " + e.issues.slice(0, 4).map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");

/** Runs one tool. Whatever goes wrong comes back to the model as an error it can read and fix. */
async function execute(s: RunState, o: RunOptions, call: Call, nowMs: number): Promise<Part> {
  s.toolCalls++;
  if (!isTool(call.name)) return reply(call, { error: `There is no tool called ${call.name}.` });
  const name: ToolName = call.name;
  const parsed = TOOLS[name].schema.safeParse(JSON.parse(joinLetters(JSON.stringify(call.args ?? {}))));
  const a = call.args as Record<string, unknown>;
  const label = String(a.url ?? a.upi_id ?? a.number ?? a.sender ?? a.ifsc ?? a.query ?? a.kind ?? "").slice(0, 90);
  o.emit({ t: "tool_start", id: call.id, name, target: unmask(label, s.vault) });

  const reject = (reason: string) => {
    o.emit({ t: "rejected", id: call.id, name, reason: unmask(reason, s.vault) });
    return reply(call, { error: reason });
  };
  const ok = (note: string, response: Record<string, unknown> = { ok: true }) => {
    o.emit({ t: "tool_end", id: call.id, name, result: null, note });
    return reply(call, response);
  };
  const checked = (r: CheckResult, key: string) => {
    s.checked.push(checkKey(name, name === "inspect_link" ? key : mask(key, s.vault).text));
    s.file.checks.push(r);
    o.emit({ t: "tool_end", id: call.id, name, result: r, note: "" });
    const m = mask([r.summary, ...r.facts].join("\n"), s.vault); // results can echo the real value
    return reply(call, { status: r.status, findings: m.text });
  };
  /** Adds how often others reported this. A few reports are only mentioned, because anyone can be wrong or lie. */
  const withReports = async (r: CheckResult, kind: ShareKind, value: string): Promise<CheckResult> => {
    const hit = r.status === "good" || r.shared ? null : await o.seen?.(kind, value).catch(() => null);
    if (!hit) return r;
    return { ...r, facts: [...r.facts, seenFact(hit)], status: hit.count >= ENOUGH && r.status === "info" ? "warn" : r.status };
  };
  if (!parsed.success) return reject(issues(parsed.error));
  const d = parsed.data as any;

  switch (name) {
    case "read_screenshot": {
      if (!s.hasImage) return reject("There is no screenshot in this case.");
      const m = mask(d.transcript, s.vault);
      s.vault = m.vault;
      s.file.transcript = d.transcript;
      s.masked = `${s.masked}\n${m.text}`;
      return ok("Screenshot read", { ok: true, masked_transcript: m.text, note: "Use these tokens from now on." });
    }
    case "inspect_link":
      {
      const r = await inspectLink(d.url, o.fetcher, new Date(nowMs));
      return checked(await withReports(r, "site", r.target), d.url);
    }
    case "check_upi_id": {
      const value = unmask(d.upi_id, s.vault);
      if (!/^[^@\s]+@[^@\s]+$/.test(value)) return reject("That is not a UPI ID. Use the token from the message, such as [UPI_1].");
      return checked(await withReports(checkUpi(value, d.claimed_owner), "upi", value), d.upi_id);
    }
    case "check_phone_number": {
      const value = unmask(d.number, s.vault);
      if (value.replace(/\D/g, "").length < 3) return reject("That is not a phone number. Use the token from the message, such as [PHONE_1].");
      return checked(await withReports(checkPhone(value, d.claimed_caller), "phone", value), d.number);
    }
    case "check_sms_sender":
      return checked(checkSender(d.sender, d.claimed_sender), d.sender);
    case "lookup_ifsc":
      return checked(await checkIfsc(d.ifsc, o.fetcher), d.ifsc);
    case "search_official_rules": {
      const hits = searchRules(d.query);
      for (const r of hits) if (!s.file.rules_used.includes(r.id)) s.file.rules_used.push(r.id);
      return ok(hits.length ? hits.map((r) => r.title).join(" · ") : "Nothing found", {
        results: hits.map((r) => ({ id: r.id, title: r.title, text: r.text, source: r.source })),
        note: hits.length ? undefined : "No rule found. Don't state one.",
      });
    }
    case "log_evidence": {
      const bad: string[] = [];
      let kept = 0;
      for (const it of d.items as { quote: string; flag: string; why: string }[]) {
        it.quote = mask(it.quote, s.vault).text; // a quote from a screenshot can carry the real value
        if (!quoteIsReal(it.quote, s.masked)) {
          bad.push(it.quote);
          continue;
        }
        const quote = unmask(it.quote, s.vault);
        if (s.file.evidence.some((e) => flat(e.quote).replace(/[.!]+$/, "") === flat(quote).replace(/[.!]+$/, ""))) continue;
        kept++;
        s.file.evidence.push({ id: `e${s.file.evidence.length + 1}`, quote, flag: plain(unmask(it.flag, s.vault)), why: unmask(it.why, s.vault) });
      }
      if (bad.length) {
        o.emit({ t: "rejected", id: call.id, name, reason: `These words are not in the message: "${unmask(bad.join('", "'), s.vault)}"` });
        return reply(call, { kept, error: `Not found word for word in the message: ${JSON.stringify(bad)}. Copy exact words, or leave them out.` });
      }
      return ok(`${kept} found`, { kept });
    }
    case "give_verdict": {
      if (!s.file.evidence.length) return reject("Log evidence from the message first.");
      const left = uncheckedIndicators(s.masked, new Set(s.checked), s.vault);
      if (left.length) return reject(`You have not checked: ${left.join("; ")}. Check them, then give the verdict.`);
      // A message that names an account or a UPI ID is about money, whatever the AI put in asks_for.
      const payee = /\[(ACCOUNT|UPI)_\d+\]/.test(s.masked);
      if (d.asks_for === "nothing_risky" && !payee && (d.level === "scam" || d.level === "likely_scam") && s.situation === "suspicious") {
        return reject("You found that the message asks for nothing risky, so calling it a scam rests on what it might ask later. That is a guess. Use likely_genuine if the person can confirm it with someone they already know, and tell them how. Use unclear if something in it doesn't add up.");
      }
      const scam = d.level === "scam" || d.level === "likely_scam";
      // A registered sender name that passed its check can't be a reason to call the message a scam.
      const fine = s.file.checks.filter((c) => c.tool === "check_sms_sender" && c.status !== "warn" && c.status !== "bad").map((c) => c.target);
      const misused = scam && s.situation === "suspicious" ? s.file.evidence.filter((e) => fine.includes(e.quote.trim())) : [];
      if (misused.length) {
        s.file.evidence = s.file.evidence.filter((e) => !misused.includes(e));
        return reject(`Your own check found that ${misused[0]!.quote} is a registered sender name, so it isn't a sign of a scam and was taken out of the evidence. Look again at what the message asks for. If it only points to an app or place the person already uses, and asks for no payment, code or details through a link, use likely_genuine.`);
      }
      delete d.asks_for;
      // A rule it never looked up is left out of the verdict. Sending the whole verdict back for that would cost a turn.
      const unseen = (d.rule_ids as string[]).filter((r) => !s.file.rules_used.includes(r));
      d.rule_ids = (d.rule_ids as string[]).filter((r) => s.file.rules_used.includes(r));
      if (unseen.length) o.emit({ t: "rejected", id: call.id, name, reason: `Left out rules it never looked up: ${unseen.join(", ")}` });
      s.file.verdict = { ...d, headline: unmask(d.headline, s.vault), reasons: d.reasons.map((r: string) => unmask(r, s.vault)), uncertainty: unmask(d.uncertainty, s.vault) };
      return ok(d.level);
    }
    case "work_out_deadlines": {
      const r = computeDeadlines(d.paid_at, d.loss_rupees, nowMs);
      if ("error" in r) return reject(r.error);
      if (!caseMentions(s, d.loss_rupees)) return reject(`The amount ${d.loss_rupees} is not in the case. Use the amount the person gave.`);
      s.situation = "paid";
      s.file.deadlines = r;
      for (const id of r.rule_ids) if (!s.file.rules_used.includes(id)) s.file.rules_used.push(id);
      return ok(`Report to the bank by ${r.report_by}`, { ...r });
    }
    case "write_timeline": {
      const facts = `${s.masked} ${JSON.stringify(s.file.answers)} ${s.file.deadlines?.paid_at ?? ""}`;
      const made: string[] = [];
      s.file.timeline = d.entries.map((e: { time: string; event: string }) => {
        const invented = inventedTime(e.time, facts);
        if (invented) made.push(e.time);
        return { time: invented ? "Not known" : e.time, event: unmask(e.event, s.vault) };
      });
      if (!made.length) return ok(`${d.entries.length} events`);
      o.emit({ t: "rejected", id: call.id, name, reason: `Nobody gave these times, so they now say "Not known": ${made.join("; ")}` });
      return reply(call, { ok: true, note: `These times are not in the case and were changed to "Not known": ${made.join("; ")}` });
    }
    case "write_action_plan": {
      if (!s.file.verdict) return reject("Give the verdict first.");
      const steps: PlanStep[] = d.steps.map((p: any) => ({ ...p, contact: p.contact === "none" ? null : p.contact, draft: p.draft === "none" ? null : p.draft }));
      const problems = planProblems(steps, s.situation === "paid", s.vault, s.situation === "suspicious" && !s.file.answers.length, s.file.checks.filter((c) => c.tool === "inspect_link" && c.status === "good").map((c) => c.target));
      if (problems.length) return reject(problems.join(" "));
      const order = { now: 0, today: 1, week: 2 } as const;
      s.file.plan = steps
        .map((p) => ({ ...p, title: unmask(p.title, s.vault), detail: unmask(p.detail, s.vault) }))
        .sort((x, y) => order[x.when] - order[y.when]);
      return ok(`${steps.length} steps`);
    }
    case "write_draft": {
      if (d.subject) d.body = d.body.replace(/^\s*Subject\s*:.*\n+/im, "\n").trimStart();
      const whole = `${d.subject}\n${d.body}`;
      const unknown = unknownTokens(whole, s.vault);
      if (unknown.length) return reject(`${unknown.join(", ")} doesn't exist in this case. Use a placeholder such as [transaction ID].`);
      const invented = inventedNumbers(whole, caseFacts(s.file, s.masked, istStamp(nowMs)));
      if (invented.length) return reject(`These numbers are not in the case: ${invented.join(", ")}. Use a placeholder in square brackets.`);
      const later = futureDates(whole, istDate(nowMs), s.file);
      if (later.length) return reject(`These dates are in the future: ${later.join(", ")}. Today is ${istDate(nowMs)}. Use the real date.`);
      const claim = claimsReport(whole, `${s.typed} ${JSON.stringify(s.file.answers)}`);
      if (claim) return reject(`The draft says "${claim}", but nothing has been reported yet. Leave it out, or write [1930 acknowledgement number] for the person to fill in.`);
      if (/https?:\/\/|www\./i.test(whole.replace(/https:\/\/cybercrime\.gov\.in/g, "")) && d.kind !== "ncrp_complaint" && d.kind !== "platform_report") return reject("Don't put web addresses in this draft.");
      d.body = notTheirs(d.body, `${s.typed} ${JSON.stringify(s.file.answers)}`);
      const { body, removed } = wrongAccount(d.body, s.masked);
      if (removed.length) {
        d.body = body;
        o.emit({ t: "rejected", id: call.id, name, reason: `Left out, because it's the account they are asking for now and not where the money went: ${unmask(removed.join("; "), s.vault)}` });
      }
      const draft: Draft = { kind: d.kind, subject: unmask(d.subject, s.vault), body: unmask(d.body, s.vault) };
      s.file.drafts = [...s.file.drafts.filter((x) => x.kind !== draft.kind), draft];
      return ok(d.kind);
    }
    case "ask_victim":
    case "finish_case":
      return reply(call, { ok: true });
  }
}

function caseMentions(s: RunState, amount: number): boolean {
  const facts = `${s.masked} ${JSON.stringify(s.file.answers)}`;
  const nums = (facts.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, "")));
  const sum = nums.filter((n) => n >= 100).reduce((x, y) => x + y, 0);
  return nums.includes(amount) || nums.some((n) => n * 100_000 === amount || n * 1000 === amount || n * 10_000_000 === amount) || Math.abs(sum - amount) < 1;
}
