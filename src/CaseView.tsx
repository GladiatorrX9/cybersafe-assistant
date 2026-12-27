import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { contactById } from "../agent/contacts.ts";
import { ruleById } from "../agent/rules.ts";
import type { CaseFile, CheckResult, Deadlines, Draft, Lang, PlanStep, Question, Situation } from "../agent/types.ts";
import { joinLetters, mask } from "../agent/vault.ts";
import { Codes } from "./Codes.tsx";
import { Dial } from "./Dial.tsx";
import { useElapsed } from "./elapsed.ts";
import { Foot } from "./Home.tsx";
import { LOCALE, type Key, type T } from "./i18n.ts";
import { Share, type Sharing } from "./Share.tsx";
import { useKept, type Phase, type Trouble as Problem } from "./kept.ts";

export type LogItem =
  | { kind: "say"; text: string }
  | { kind: "tool"; id: string; name: string; target: string; state: "running" | "done" | "caught"; result: CheckResult | null; note: string };

const TOOL: Record<string, Record<Lang, string>> = {
  read_screenshot: { en: "Reading the screenshot", hi: "स्क्रीनशॉट पढ़ना", mr: "स्क्रीनशॉट वाचणे" },
  listen: { en: "Listening to the recording", hi: "रिकॉर्डिंग सुनना", mr: "रेकॉर्डिंग ऐकणे" },
  read_qr: { en: "Reading the QR code", hi: "QR कोड पढ़ना", mr: "QR कोड वाचणे" },
  inspect_link: { en: "Checking the link", hi: "लिंक की जाँच", mr: "लिंक तपासणे" },
  check_upi_id: { en: "Checking the UPI ID", hi: "UPI ID की जाँच", mr: "UPI ID तपासणे" },
  check_phone_number: { en: "Checking the number", hi: "नंबर की जाँच", mr: "नंबर तपासणे" },
  check_sms_sender: { en: "Checking the SMS sender", hi: "SMS भेजने वाले की जाँच", mr: "SMS पाठवणाऱ्याची तपासणी" },
  lookup_ifsc: { en: "Finding the bank branch", hi: "बैंक शाखा खोजना", mr: "बँक शाखा शोधणे" },
  search_official_rules: { en: "Looking up official rules", hi: "सरकारी नियम देखना", mr: "सरकारी नियम पाहणे" },
  log_evidence: { en: "Marking the evidence", hi: "सबूत चिह्नित करना", mr: "पुरावा नोंदवणे" },
  give_verdict: { en: "Giving a verdict", hi: "फ़ैसला देना", mr: "निष्कर्ष देणे" },
  ask_victim: { en: "Asking you", hi: "आपसे पूछना", mr: "तुम्हाला विचारणे" },
  work_out_deadlines: { en: "Working out the deadlines", hi: "समय-सीमा निकालना", mr: "मुदत काढणे" },
  write_timeline: { en: "Setting out what happened", hi: "घटना का क्रम लिखना", mr: "घटनाक्रम लिहिणे" },
  write_action_plan: { en: "Writing your plan", hi: "आपकी योजना लिखना", mr: "तुमची योजना लिहिणे" },
  write_draft: { en: "Writing a draft", hi: "मसौदा लिखना", mr: "मसुदा लिहिणे" },
  finish_case: { en: "Closing the case", hi: "मामला पूरा करना", mr: "प्रकरण पूर्ण करणे" },
};
const QUIET = new Set(["give_verdict", "write_draft", "write_action_plan", "log_evidence", "write_timeline", "work_out_deadlines", "finish_case", "ask_victim", "read_screenshot", "listen"]);

export function CaseView(p: {
  t: T;
  lang: Lang;
  phase: Phase;
  text: string;
  image: string | null;
  codes: string[];
  log: LogItem[];
  file: CaseFile | null;
  questions: Question[];
  error: Problem | null;
  recorded: string | null;
  situation: Situation;
  share: Sharing | null;
  onShared: () => void;
  onAnswer: (a: Record<string, string>) => void;
  onRetry: () => void;
  onReplay: (() => void) | null;
  onClear: () => void;
}) {
  const { t, lang, phase, file } = p;
  const v = file?.verdict;
  const busy = phase === "working";
  const genuine = v?.level === "likely_genuine";
  // Only the rules the case rests on, not everything a search brought back.
  const cited = [...new Set([...(v?.rule_ids ?? []), ...(file?.deadlines?.rule_ids ?? [])])];
  const wide = useMemo(() => matchMedia("(min-width: 861px)").matches, []);

  return (
    <main className="case">
      {p.recorded && <p className="recorded">{t("recordedNote", { date: p.recorded })}</p>}
      <div className="status" role="status">
        <h1>{phase === "done" ? t("done") : phase === "ask" ? t("askTitleN") : phase === "error" ? t(p.error === "interrupted" ? "paused" : "plan") : t("working")}</h1>
        {busy && <i className="pulse" aria-hidden="true" />}
        {phase === "done" && <a className="to-log no-print" href="#log">{t("log")} ({p.log.filter((l) => l.kind === "tool").length})</a>}
      </div>
      <p className="kept no-print">{t("kept")} <button className="link" onClick={p.onClear}>{t("clear")}</button></p>

      <div className="cols">
        <div className="main-col">
          {v && (
            <section className={`verdict ${v.level}`}>
              <p className="kind">{t(`v_${v.level}` as Key)}{v.scam_type && !/^none$/i.test(v.scam_type) ? `: ${v.scam_type}` : ""}</p>
              <h2>{v.headline}</h2>
              <ul>{v.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </section>
          )}

          {phase === "ask" && <Ask t={t} lang={lang} questions={p.questions} onAnswer={p.onAnswer} />}
          {phase === "error" && <Trouble {...p} />}

          {file?.deadlines && !genuine && <Clock t={t} lang={lang} d={file.deadlines} live={!p.recorded} />}

          {!!file?.plan.length && <Plan t={t} steps={file.plan} />}
          {!!file?.drafts.length && phase !== "ask" && <Drafts t={t} drafts={file.drafts} />}
          {file?.closing && <p className="closing">{file.closing}</p>}
          {phase === "done" && (
            <div className="row no-print">
              <button className="btn main" onClick={() => print()}>{t("save")}</button>
              <button className="btn" onClick={p.onClear}>{t("again")}</button>
            </div>
          )}
          {phase === "done" && p.share && !p.recorded && <Share t={t} share={p.share} onSent={p.onShared} />}
          <Log t={t} lang={lang} log={p.log} open={!v || busy || wide} />
        </div>

        <aside>
          <Source t={t} text={p.text} image={p.image} codes={p.codes} heard={p.log.some((l) => l.kind === "tool" && l.name === "listen") ? file?.transcript ?? "" : ""} quotes={file?.evidence.map((e) => e.quote) ?? []} genuine={genuine} />
          {!!file?.evidence.length && (
            <section>
              <h3>{t(!v ? "evidenceNow" : v.level === "scam" || v.level === "likely_scam" ? "evidence" : "evidenceOk")}</h3>
              <ul className="evidence">{file.evidence.map((e) => <li key={e.id}><mark className={genuine ? "ok" : ""}>{e.quote}</mark><strong>{e.flag}</strong><p>{e.why}</p></li>)}</ul>
            </section>
          )}
          {v?.uncertainty && <section><h3>{t("unsure")}</h3><p>{v.uncertainty}</p></section>}
          {!!file?.timeline.length && (
            <section><h3>{t("timeline")}</h3><ol className="timeline">{file.timeline.map((e, i) => <li key={i}><b>{e.time === "Not known" ? t("timeUnknown") : e.time}</b><span>{e.event}</span></li>)}</ol></section>
          )}
          {!!cited.length && (
            <section>
              <h3>{t("rules")}</h3>
              <ul className="rules">
                {cited.map((id) => ruleById(id)).filter((r) => !!r).map((r) => (
                  <li key={r.id}><details><summary>{r.title}</summary><p>{r.text}</p><a href={r.url} target="_blank" rel="noreferrer">{t("source")}: {r.source}</a></details></li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
      <Foot t={t} />
    </main>
  );
}

/** The time passed keeps moving, except in a recorded run, where it stays as it was. */
function Clock({ t, lang, d, live }: { t: T; lang: Lang; d: Deadlines; live: boolean }) {
  const minutes = useElapsed(d.paid_at, d.minutes_since, live);
  const by = new Date(d.report_by + "T00:00:00").toLocaleDateString(LOCALE[lang], { weekday: "short", day: "numeric", month: "short" }).replaceAll(" ", "\u00a0");
  return (
    <section className="clock">
      <Dial minutes={minutes} label={`${ago(minutes, lang)} ${t("sincePaid")}`} />
      <div>
        <p className="big">{ago(minutes, lang)}</p>
        <p>{t("sincePaid")}</p>
        <p className="by">{t("tellBank", { d: by })}</p>
        {d.compensation.possible && <p>{t("comp", { x: rupees(d.compensation.amount ?? 0) })}</p>}
      </div>
    </section>
  );
}

const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

function ago(min: number, lang: Lang): string {
  const u = { en: ["min", "h", "days"], hi: ["मिनट", "घंटे", "दिन"], mr: ["मिनिटे", "तास", "दिवस"] }[lang] as [string, string, string];
  if (min < 60) return `${min} ${u[0]}`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} ${u[1]}${min % 60 ? ` ${min % 60} ${u[0]}` : ""}`;
  return `${Math.floor(min / 1440)} ${u[2]}`;
}

function Source({ t, text, image, codes, heard, quotes, genuine }: { t: T; text: string; image: string | null; codes: string[]; heard: string; quotes: string[]; genuine: boolean }) {
  const [ai, setAi] = useState(false);
  const masked = useMemo(() => {
    const typed = mask(text, {}), said = mask(heard, typed.vault);
    return { text: typed.text, heard: said.text, hidden: typed.hidden + said.hidden };
  }, [text, heard]);
  return (
    <section className="source">
      <div className="source-head">
        <h3>{t(ai ? "asAi" : "yours")}</h3>
        {masked.hidden > 0 && <button className="link no-print" aria-pressed={ai} onClick={() => setAi(!ai)}>{t(ai ? "asYou" : "asAi")}</button>}
      </div>
      {image && <img src={image} alt={t("picAdded")} decoding="sync" />}
      <Codes t={t} codes={codes} />
      {text && <p className="pasted">{ai ? tokens(masked.text) : highlight(joinLetters(text), quotes, genuine)}</p>}
      {heard && <><h4>{t("heard")}</h4><p className="pasted">{ai ? tokens(masked.heard) : highlight(heard, quotes, genuine)}</p><p className="fine">{t("heardNote")}</p></>}
    </section>
  );
}

const tokens = (text: string) => text.split(/(\[[A-Z]+(?:_\d+)?\])/).map((s, i) => (i % 2 ? <span className="token" key={i}>{s}</span> : s));

function highlight(text: string, quotes: string[], genuine: boolean): ReactNode[] {
  const spans: [number, number][] = [];
  const lower = text.toLowerCase();
  for (const q of quotes) {
    const pattern = q.trim().toLowerCase().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
    const m = pattern ? lower.match(new RegExp(pattern)) : null;
    if (m?.index !== undefined) spans.push([m.index, m.index + m[0].length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let at = 0;
  for (const [from, to] of spans) {
    if (to <= at) continue;
    const start = Math.max(from, at);
    out.push(text.slice(at, start), <mark key={start} className={genuine ? "ok" : ""}>{text.slice(start, to)}</mark>);
    at = to;
  }
  return [...out, text.slice(at)];
}

function Log({ t, lang, log, open }: { t: T; lang: Lang; log: LogItem[]; open: boolean }) {
  const [shown, setShown] = useState(open);
  useEffect(() => setShown(open), [open]);
  return (
    <details className="log" id="log" open={shown} onToggle={(e) => setShown(e.currentTarget.open)}>
      <summary>{t("log")} <span>{log.filter((l) => l.kind === "tool").length}</span></summary>
      <ol>
        {log.map((l, i) =>
          l.kind === "say" ? (
            <li key={i} className="say">{l.text}</li>
          ) : (
            <li key={i} className={`tool ${l.state} ${l.result?.status ?? ""}`}>
              <div className="tool-head"><b>{TOOL[l.name]?.[lang] ?? l.name}</b>{l.target && l.name !== "write_draft" && <code>{l.target}</code>}{l.name === "write_draft" && l.target && <span>{t(`d_${l.target}` as Key)}</span>}</div>
              {l.state === "caught" && <p className="caught"><b>{t("caught")}.</b> {l.note}</p>}
              {l.result && (
                <details>
                  <summary>{l.result.status === "failed" ? `${t("c_failed")}. ` : ""}{l.result.summary}</summary>
                  <ul>{l.result.facts.map((f) => <li key={f}>{f}</li>)}</ul>
                </details>
              )}
              {l.state === "done" && !l.result && !QUIET.has(l.name) && <p>{l.note}</p>}
            </li>
          ),
        )}
      </ol>
    </details>
  );
}

function Plan({ t, steps }: { t: T; steps: PlanStep[] }) {
  const [ticked, setTicked] = useKept<string[]>("ticks", []);
  const groups = (["now", "today", "week"] as const).map((w) => ({ w, list: steps.map((s, i) => ({ s, i })).filter((x) => x.s.when === w) })).filter((g) => g.list.length);
  return (
    <section className="plan">
      <h2>{t("plan")}</h2>
      {groups.map(({ w, list }) => (
        <div key={w} className={`when ${w}`}>
          <h3>{t(w)}</h3>
          <ol>
            {list.map(({ s, i }) => {
              const c = contactById(s.contact);
              const name = `${i} ${s.title}`, on = ticked.includes(name);
              return (
                <li key={i} className={on ? "ticked" : ""}>
                  <label>
                    <input type="checkbox" checked={on} onChange={() => setTicked(on ? ticked.filter((x) => x !== name) : [...ticked, name])} />
                    <span><strong>{s.title}</strong><span>{s.detail}</span></span>
                  </label>
                  {(c || s.draft) && (
                    <div className="row">
                      {c?.tel && <a className="btn call" href={`tel:${c.tel}`}>{t("call", { x: c.tel })}</a>}
                      {c?.url && <a className="btn" href={c.url} target="_blank" rel="noreferrer">{t("open", { x: new URL(c.url).hostname.replace(/^www\./, "") })}</a>}
                      {s.draft && <a className="btn" href={`#draft-${s.draft}`}>{t("readDraft")}</a>}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}

function Drafts({ t, drafts }: { t: T; drafts: Draft[] }) {
  return (
    <section className="drafts">
      <h2>{t("drafts")}</h2>
      <p>{t("draftsNote")}</p>
      {drafts.map((d) => <DraftCard key={d.kind} t={t} d={d} />)}
    </section>
  );
}

function DraftCard({ t, d }: { t: T; d: Draft }) {
  // An edit belongs to the draft it was made on. If the agent rewrites the draft, the new one shows.
  const [edit, setEdit] = useKept(`draft-${d.kind}`, { of: "", body: "" });
  const body = edit.of === d.body ? edit.body : d.body;
  const [copied, setCopied] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!area.current) return;
    area.current.style.height = "auto";
    area.current.style.height = `${area.current.scrollHeight + 2}px`;
  }, [body]);
  const whole = d.subject ? `${d.subject}\n\n${body}` : body;
  return (
    <article id={`draft-${d.kind}`}>
      <h3>{t(`d_${d.kind}` as Key)}</h3>
      {d.subject && <p className="subject">{d.subject}</p>}
      <textarea ref={area} aria-label={t(`d_${d.kind}` as Key)} value={body} onChange={(e) => setEdit({ of: d.body, body: e.target.value })} />
      <div className="print-only">{body}</div>
      <div className="row no-print">
        <button className="btn main" onClick={() => void navigator.clipboard.writeText(whole).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>{copied ? t("copied") : t("copy")}</button>
        {"share" in navigator && <button className="btn" onClick={() => void navigator.share({ text: whole }).catch(() => {})}>{t("share")}</button>}
      </div>
    </article>
  );
}

function Ask({ t, lang, questions, onAnswer }: { t: T; lang: Lang; questions: Question[]; onAnswer: (a: Record<string, string>) => void }) {
  const [a, setA] = useKept<Record<string, string>>("answers", {});
  const set = (id: string, v: string) => setA({ ...a, [id]: v });
  const local = (v: string) => (v ? `${v}:00+05:30` : "");
  return (
    <form className="ask" onSubmit={(e) => { e.preventDefault(); onAnswer(a); }}>
      {questions.map((q) => (
        <fieldset key={q.id}>
          <legend>{q.question}</legend>
          {q.kind === "yesno" || q.kind === "choice" ? (
            <div className="pick">
              {(q.kind === "yesno" ? [t("yes"), t("no"), t("dontKnow")] : [...q.options, t("dontKnow")]).map((o) => (
                <label key={o}><input type="radio" name={q.id} checked={a[q.id] === o} onChange={() => set(q.id, o)} /><span>{o}</span></label>
              ))}
            </div>
          ) : (
            <input
              aria-label={q.question}
              type={q.kind === "datetime" ? "datetime-local" : "text"}
              inputMode={q.kind === "amount" ? "numeric" : undefined}
              lang={LOCALE[lang]}
              maxLength={200}
              defaultValue={(a[q.id] ?? "").replace(/^Rs |:00\+05:30$/g, "")}
              onChange={(e) => set(q.id, q.kind === "datetime" ? local(e.target.value) : q.kind === "amount" && e.target.value ? `Rs ${e.target.value}` : e.target.value)}
            />
          )}
        </fieldset>
      ))}
      <button className="btn main">{t("goOn")}</button>
    </form>
  );
}

/** Works without the AI, because the first steps are the same for everyone. */
function Trouble(p: Parameters<typeof CaseView>[0]) {
  const { t, error } = p;
  const key: Key = error === "interrupted" ? "e_interrupted" : error === "expired" ? "e_expired" : error === "bad_request" ? "e_bad" : error === "limit" ? "e_limit" : error === "declined" ? "e_declined" : error === "unheard" ? "e_unheard" : error === "model" ? "e_model" : "e_busy";
  const steps = !(error === "interrupted" && p.situation !== "paid") && key !== "e_expired" && key !== "e_bad" && key !== "e_unheard" && !p.file?.plan.length;
  return (
    <section className="trouble">
      <p>{t(key)}</p>
      {steps && (
        <ol className="fallback">
          <li><strong>{t("f1")}</strong><span>{t("f1t")}</span><a className="btn call" href="tel:1930">{t("call", { x: "1930" })}</a></li>
          <li><strong>{t("f2")}</strong><span>{t("f2t")}</span></li>
          <li><strong>{t("f3")}</strong><span>{t("f3t")}</span><a className="btn" href="https://cybercrime.gov.in" target="_blank" rel="noreferrer">{t("open", { x: "cybercrime.gov.in" })}</a></li>
        </ol>
      )}
      <div className="row">
        <button className="btn main" onClick={p.onRetry}>{t("retry")}</button>
        {p.onReplay && error === "limit" && <button className="btn" onClick={p.onReplay}>{t("recorded")}</button>}
        <button className="btn" onClick={p.onClear}>{t("again")}</button>
      </div>
    </section>
  );
}
