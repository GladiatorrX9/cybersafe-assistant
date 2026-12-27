/** Drives the real screens in a simulated browser, with the real loop and a scripted model behind them. */
import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer, type ViteDevServer } from "vite";
import { answerQuestions, newRun, run, type RunState } from "../agent/loop.ts";
import { emptyCase, type AgentEvent, type Recording } from "../agent/types.ts";
import { lookups, scripted, type Scripted } from "./fake.ts";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://cybersafe.test/", pretendToBeVisual: true });
const g = globalThis as any;
for (const k of ["window", "document", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "HTMLDialogElement", "Element", "Node", "Event", "localStorage", "sessionStorage", "getComputedStyle", "MutationObserver", "DocumentFragment"]) g[k] = k === "window" ? dom.window : (dom.window as any)[k];
Object.defineProperty(g, "navigator", { value: dom.window.navigator, configurable: true });
g.scrollTo = () => {};
g.matchMedia = () => ({ matches: false });
g.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };

let vite: ViteDevServer;
let App: any, React: any, rtl: typeof import("@testing-library/react"), user: any;

before(async () => {
  vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
  App = (await vite.ssrLoadModule("/src/App.tsx")).App;
  React = await import("react");
  rtl = await import("@testing-library/react");
  user = (await import("@testing-library/user-event")).default.setup({ document: dom.window.document });
});
after(() => vite.close());

const sse = (events: AgentEvent[]) => new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });

const paid: Scripted[] = [
  { text: "I'll check the account and the number.", calls: [["check_phone_number", { number: "[PHONE_1]", claimed_caller: "CBI" }], ["check_upi_id", { upi_id: "[UPI_1]", claimed_owner: "RBI" }], ["lookup_ifsc", { ifsc: "HDFC0000001" }], ["search_official_rules", { query: "digital arrest video call police" }], ["search_official_rules", { query: "report unauthorised payment days bank compensation" }]] },
  { calls: [["log_evidence", { items: [{ quote: "under digital arrest", flag: "Fake arrest", why: "No law allows it." }] }], ["give_verdict", { asks_for: "money", category: "other", level: "scam", scam_type: "Digital arrest", headline: "No officer arrests people on a video call", reasons: ["The caller claims a digital arrest."], uncertainty: "", rule_ids: [] }]] },
  { calls: [["ask_victim", { questions: [{ id: "bank_called", question: "Have you called the bank?", kind: "yesno", options: [] }] }]] },
  { calls: [
    ["write_action_plan", { steps: [
      { title: "Call 1930", detail: "Read the script.", when: "now", contact: "helpline_1930", draft: "call_script_1930" },
      { title: "Tell the bank", detail: "Ask them to block UPI.", when: "now", contact: "your_bank", draft: "bank_dispute" },
      { title: "File the complaint", detail: "Add your screenshots.", when: "today", contact: "ncrp", draft: "ncrp_complaint" },
    ] }],
    ["write_draft", { kind: "call_script_1930", subject: "", body: "I lost Rs 48,500. It went to [UPI_1], UTR [REF_1]." }],
    ["write_draft", { kind: "bank_dispute", subject: "Fraud", body: "Please block my UPI." }],
    ["write_draft", { kind: "ncrp_complaint", subject: "", body: "I was cheated." }],
    ["finish_case", { closing: "You did the right thing by stopping." }],
  ] },
];

/** Stands in for the server: the real loop, a scripted model, fake lookups. */
const rejected: string[] = [];
function server(turns: Scripted[]) {
  let state: RunState | null = null;
  const sent: any[] = [];
  const model = scripted(turns);
  g.fetch = async (url: string, init: RequestInit) => {
    if (url === "/api/recorded") return new Response(null, { status: 204 });
    assert.equal(url, "/api/agent");
    const body = JSON.parse(String(init.body));
    sent.push(body);
    if (body.state) answerQuestions(state!, body.answers);
    else state = newRun({ text: body.text, lang: body.lang, situation: body.situation, nowMs: Date.now() });
    const events: AgentEvent[] = [];
    const out = await run(state!, { model, fetcher: lookups(), emit: (e) => { if (e.t === "rejected") rejected.push(e.reason); events.push(structuredClone(e)); }, budgetMs: 60_000 }).catch((e) => { console.error(e); throw e; });
    if (out === "ask") events.push({ t: "ask", questions: (state!.waiting!.call.args as any).questions, state: "sealed" });
    return sse(events);
  };
  return sent;
}

function open(o: { refresh?: boolean } = {}) {
  rtl.cleanup();
  if (!o.refresh) sessionStorage.clear();
  dom.window.document.body.innerHTML = "";
  localStorage.setItem("lang", "en");
  return rtl.within(rtl.render(React.createElement(App)).baseElement as HTMLElement);
}

test("a paid case runs from the sample to the finished plan", async () => {
  const sent = server(paid);
  const s = open();
  await user.click(s.getByText(/money sent/));
  assert.ok(s.getByText(/personal details will be hidden/));
  await user.click(s.getByRole("button", { name: "Start the agent" }));
  await s.findByText("Have you called the bank?").catch(() => assert.fail(rejected.join(" | ")));
  assert.ok(s.getByText("No officer arrests people on a video call"), "the verdict shows before the question");
  await user.click(s.getByLabelText("No"));
  await user.click(s.getByRole("button", { name: "Continue" }));
  await s.findByText("Your case is ready");
  assert.deepEqual(rejected, []);
  assert.deepEqual(sent[1].answers, { bank_called: "No" });
  assert.equal((s.getByRole("link", { name: "Call 1930" }) as HTMLAnchorElement).getAttribute("href"), "tel:1930");
  const script = s.getByLabelText("What to say to 1930") as HTMLTextAreaElement;
  assert.match(script.value, /safe\.custody\.rbi@oksample/, "the real UPI ID is back in the draft");
  assert.equal(s.getAllByText("under digital arrest").length, 2, "the quote is marked in the message and listed");
  await user.click(s.getByRole("button", { name: "What the AI sees" }));
  assert.ok(s.getAllByText("[UPI_1]").length);
});

const tape: Recording = {
  recorded_at: "2026-12-26T18:30:00Z", lang: "en", situation: "paid", model: "scripted", text: "Sample",
  events: [{ at: 10, e: { t: "say", text: "Looking at the account." } }, { at: 20, e: { t: "done", file: emptyCase("Sample"), turns: 1, toolCalls: 0 } }],
};

test("a used-up quota still shows the first steps", async () => {
  g.fetch = async (url: string) => (url === "/api/recorded" ? Response.json(tape) : Response.json({ t: "error", code: "limit", message: "" }, { status: 429 }));
  const s = open();
  await user.type(s.getByRole("textbox"), "I sent money to a stranger");
  await user.click(s.getByRole("button", { name: "Start the agent" }));
  await s.findByText(/quota is used up/);
  assert.ok(s.getByRole("link", { name: "Call 1930" }));
  await user.click(s.getByRole("button", { name: "Watch a recorded run" }));
  await s.findByText(/recording of a real run on a made-up case/);
  await s.findByText("Your case is ready");
});

test("the on-call screen says hang up, in all three languages", async () => {
  const s = open();
  for (const [name, words] of [["English", "Hang up now."], ["हिन्दी", "अभी फ़ोन काट दें।"], ["मराठी", null]] as const) {
    await user.click(s.getByRole("button", { name }));
    const b = s.getAllByRole("button").find((x) => x.className === "oncall")!;
    await user.click(b);
    const d = dom.window.document.querySelector("dialog.panic")!;
    if (words) assert.equal(d.querySelector("h2")!.textContent, words);
    assert.ok(d.querySelector("h2")!.textContent);
    await user.click(d.querySelector("button")!);
  }
});

const refresh = () => open({ refresh: true });
/** Counts the calls that use the AI, so a test can show that a refresh makes none. */
const answers = (respond: (body: any, n: number) => Response) => {
  const sent: any[] = [];
  g.fetch = async (url: string, init?: RequestInit) => {
    if (url === "/api/recorded") return new Response(null, { status: 204 });
    sent.push(JSON.parse(String(init!.body)));
    return respond(sent.at(-1), sent.length);
  };
  return sent;
};
const deadlines = (paid_at: string, minutes_since: number) => ({
  paid_at, minutes_since, regime: "until-2026" as const, report_by: "2026-12-30", report_rule: "", bank_reply_by: "", ombudsman_from: "", compensation: { possible: false, amount: null, why: "" }, rule_ids: [],
});

test("a refresh keeps the finished case, its ticks and its edited letters", async () => {
  const sent = server(paid);
  let s = open();
  await user.click(s.getByText(/money sent/));
  await user.click(s.getByRole("button", { name: "Start the agent" }));
  await s.findByText("Have you called the bank?");
  await user.click(s.getByLabelText("No"));

  s = refresh();
  assert.equal((s.getByLabelText("No") as HTMLInputElement).checked, true, "a half-given answer is still there");
  await user.click(s.getByRole("button", { name: "Continue" }));
  await s.findByText("Your case is ready");
  assert.deepEqual(sent[1].answers, { bank_called: "No" });
  await user.click(s.getAllByRole("checkbox")[0]);
  await user.type(s.getByLabelText("Letter to your bank"), " Thank you.");

  s = refresh();
  assert.ok(s.getByText("Your case is ready"));
  assert.ok(s.getByText("No officer arrests people on a video call"));
  assert.equal((s.getAllByRole("checkbox")[0] as HTMLInputElement).checked, true);
  assert.match((s.getByLabelText("Letter to your bank") as HTMLTextAreaElement).value, /Thank you\.$/);
  assert.ok(s.getAllByText("Checking the UPI ID").length, "the log is back");
  assert.equal(sent.length, 2, "a refresh doesn't call the AI");

  await user.click(s.getByRole("button", { name: "Clear" }));
  assert.equal((s.getByRole("textbox") as HTMLTextAreaElement).value, "");
  assert.equal(sessionStorage.length, 0, "nothing is left in the tab");
  assert.ok(refresh().getByRole("button", { name: "Start the agent" }));
});

test("a refresh in the middle of a run waits, then carries on from the last saved step", async () => {
  const early: AgentEvent[] = [
    { t: "say", text: "Checking the caller." },
    { t: "saved", state: "after-turn-1" },
    { t: "tool_start", id: "x", name: "check_upi_id", target: "a@b" },
  ];
  const sent = answers((_b, n) => (n === 1
    ? new Response(new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode(early.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""))) }))
    : sse([{ t: "say", text: "Carrying on." }, { t: "done", file: emptyCase("x"), turns: 2, toolCalls: 1 }])));
  let s = open();
  await user.type(s.getByRole("textbox"), "I sent money to a stranger");
  await user.click(s.getByRole("button", { name: "Start the agent" }));
  await s.findByText("Checking the UPI ID");

  s = refresh();
  assert.ok(s.getByText(/page was refreshed while the agent was working/));
  assert.ok(s.getByText("Checking the caller."));
  assert.equal(s.queryByText("Checking the UPI ID"), null, "a step that never finished isn't shown as running");
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(sent.length, 1, "it doesn't start again by itself");

  await user.click(s.getByRole("button", { name: "Try again" }));
  await s.findByText("Your case is ready");
  assert.deepEqual(sent[1], { state: "after-turn-1" });
  assert.equal(s.getAllByText("Checking the caller.").length, 1);
});

test("a screenshot too big to keep is asked for again, and the text stays", async () => {
  sessionStorage.clear();
  sessionStorage.setItem("case", JSON.stringify({ v: 1, phase: "working", text: "They sent me this", situation: "shared", log: [], file: null, questions: [], resume: null, error: null, recorded: null, hasPicture: true }));
  const s = refresh();
  assert.ok(s.getByText(/screenshot was too big to keep/));
  assert.equal((s.getByRole("textbox") as HTMLTextAreaElement).value, "They sent me this");
});

test("a full or blocked browser store doesn't stop the app", async () => {
  const real = g.sessionStorage;
  g.sessionStorage = { get length() { return 0; }, getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); }, removeItem() { throw new Error("blocked"); }, clear() {} };
  try {
    const s = open();
    await user.type(s.getByRole("textbox"), "hello there");
    assert.equal((s.getByRole("textbox") as HTMLTextAreaElement).value, "hello there");
  } finally {
    g.sessionStorage = real;
  }
});

test("the time passed moves by itself, and catches up when the tab comes back", async (ctx) => {
  const at = Date.parse("2026-12-27T02:00:30+05:30");
  sessionStorage.clear();
  const file = { ...emptyCase("x"), deadlines: deadlines("2026-12-27 01:30 IST", 30) };
  sessionStorage.setItem("case", JSON.stringify({ v: 1, phase: "done", text: "x", situation: "paid", log: [], file, questions: [], resume: null, error: null, recorded: null, hasPicture: false }));
  answers(() => new Response(null, { status: 500 }));
  ctx.mock.timers.enable({ apis: ["Date", "setInterval"], now: at });
  let s = refresh();
  assert.ok(s.getByText("30 min"));
  await rtl.act(async () => ctx.mock.timers.tick(60_000));
  assert.ok(s.getByText("31 min"));
  ctx.mock.timers.setTime(at + 65 * 60_000);
  await rtl.act(async () => void dom.window.document.dispatchEvent(new dom.window.Event("visibilitychange")));
  assert.ok(s.getByText("1 h 35 min"));
  ctx.mock.timers.setTime(at + 70 * 60_000);
  s = refresh();
  assert.ok(s.getByText("1 h 40 min"), "right after a refresh too");
});

test("a dropped connection carries on by itself from the last saved step, and shows no step twice", async () => {
  const sent = answers((_b, n) => (n === 1
    ? sse([{ t: "say", text: "First look." }, { t: "saved", state: "one" }, { t: "say", text: "Half a turn." }])
    : n === 2
      ? sse([{ t: "say", text: "Second look." }, { t: "saved" }, { t: "say", text: "Too slow." }, { t: "continue", state: "two", rewind: true }])
      : sse([{ t: "say", text: "Third look." }, { t: "done", file: emptyCase("x"), turns: 3, toolCalls: 0 }])));
  const s = open();
  await user.type(s.getByRole("textbox"), "I sent money to a stranger");
  await user.click(s.getByRole("button", { name: "Start the agent" }));
  await s.findByText("Your case is ready");
  assert.deepEqual(sent.slice(1), [{ state: "one" }, { state: "two" }]);
  for (const kept of ["First look.", "Second look.", "Third look."]) assert.ok(s.getByText(kept));
  for (const gone of ["Half a turn.", "Too slow."]) assert.equal(s.queryByText(gone), null);
});

test("a connection that keeps dropping ends in the first steps, not in an endless loop", async () => {
  const sent = answers(() => sse([{ t: "saved", state: "same" }]));
  const s = open();
  await user.type(s.getByRole("textbox"), "I sent money to a stranger");
  await user.click(s.getByRole("button", { name: "Start the agent" }));
  await s.findByText(/isn't answering right now/);
  assert.equal(sent.length, 3);
});

test("sharing is off until the person ticks something and presses the button", async () => {
  const sent: any[] = [];
  const file = { ...emptyCase("Pay a@oksample"), verdict: { level: "scam" as const, scam_type: "Fake", headline: "A scam", reasons: ["x"], uncertainty: "", rule_ids: [] } };
  g.fetch = async (url: string, init?: RequestInit) => {
    if (url === "/api/recorded") return new Response(null, { status: 204 });
    sent.push([url, JSON.parse(String(init!.body))]);
    if (url === "/api/report") return Response.json({ ok: true });
    return sse([{ t: "done", file, turns: 1, toolCalls: 1 }, { t: "share", items: [{ kind: "upi", value: "a@oksample" }, { kind: "phone", value: "9123450987" }], receipt: "signed" }]);
  };
  const s = open();
  await user.type(s.getByRole("textbox"), "Pay a@oksample now");
  await user.click(s.getByRole("button", { name: "Start the agent" }));
  const button = (await s.findByRole("button", { name: "Share what I ticked" })) as HTMLButtonElement;
  assert.ok(button.disabled, "nothing is ticked at first");
  assert.equal(sent.length, 1);
  await user.click(s.getByLabelText("a@oksample"));
  await user.click(button);
  await s.findByText(/Thank you for warning others/);
  assert.deepEqual(sent[1], ["/api/report", { receipt: "signed", picked: [0] }]);
  const again = open({ refresh: true });
  assert.ok(again.getByText(/Thank you for warning others/), "a refresh doesn't offer it twice");
});
