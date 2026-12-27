import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentEvent, CaseFile, Lang, Question, Recording, Situation } from "../agent/types.ts";
import { callAgent } from "./api.ts";
import { CaseView, type LogItem } from "./CaseView.tsx";
import { Home } from "./Home.tsx";
import { LOCALE, translator } from "./i18n.ts";
import { forget, keep, keepPicture, restore, type Phase, type Resume, type Trouble } from "./kept.ts";
import type { Sharing } from "./Share.tsx";
import type { Recorded } from "./Sound.tsx";
import { fillTimes, SAMPLES } from "./samples.ts";

const NAMES: Record<Lang, string> = { en: "English", hi: "हिन्दी", mr: "मराठी" };
const firstLang = (): Lang => {
  const saved = localStorage.getItem("lang");
  if (saved === "en" || saved === "hi" || saved === "mr") return saved;
  const n = navigator.language.slice(0, 2);
  return n === "hi" || n === "mr" ? n : "en";
};

export function App() {
  const [lang, setLang] = useState<Lang>(firstLang);
  const t = translator(lang);
  const [was] = useState(restore);
  const [phase, setPhase] = useState<Phase>(was?.phase ?? "home");
  const [panic, setPanic] = useState(false);
  const [text, setText] = useState(was?.text ?? "");
  const [situation, setSituation] = useState<Situation>(was?.situation ?? "paid");
  const [image, setImage] = useState<string | null>(was?.picture ?? null);
  const [codes, setCodes] = useState<string[]>(was?.picture ? (was.codes ?? []) : []);
  const [pictureLost, setPictureLost] = useState(was?.pictureLost ?? false);
  const [sound, setSound] = useState<Recorded | null>(null);
  const [soundLost, setSoundLost] = useState(was?.soundLost ?? false);
  const [log, showLog] = useState<LogItem[]>(was?.log ?? []);
  const [file, setFile] = useState<CaseFile | null>(was?.file ?? null);
  const [questions, setQuestions] = useState<Question[]>(was?.questions ?? []);
  const [resume, setResume] = useState<Resume | null>(was?.resume ?? null);
  const [error, setError] = useState<Trouble | null>(was?.error ?? null);
  const [recorded, setRecorded] = useState<string | null>(was?.recorded ?? null);
  const [share, setShare] = useState<Sharing | null>(was?.share ?? null);
  const logNow = useRef(log);
  const setLog = useCallback((change: LogItem[] | ((l: LogItem[]) => LogItem[])) => {
    logNow.current = typeof change === "function" ? change(logNow.current) : change;
    showLog(logNow.current);
  }, []);
  const run = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem("lang", lang);
  }, [lang]);
  useEffect(() => keepPicture(image), [image]);
  useEffect(() => keep({ phase, text, situation, log, file, questions, resume, error, recorded, hasPicture: !!image || pictureLost, codes, hasSound: !!sound || soundLost, share }), [phase, text, situation, log, file, questions, resume, error, recorded, image, pictureLost, codes, sound, soundLost, share]);

  const mark = useRef(0);

  const receive = useCallback((e: AgentEvent): { next?: string } => {
    if (e.t === "saved") mark.current = logNow.current.length;
    if (e.t === "continue" && e.rewind) setLog((l) => l.slice(0, mark.current));
    if ((e.t === "saved" || e.t === "continue") && e.state) setResume({ state: e.state, mark: logNow.current.length });
    if (e.t === "say") setLog((l) => [...l, { kind: "say", text: e.text }]);
    if (e.t === "tool_start") setLog((l) => [...l, { kind: "tool", id: e.id, name: e.name, target: e.target, state: "running", result: null, note: "" }]);
    if (e.t === "tool_end") setLog((l) => patch(l, e.id, { state: "done", result: e.result, note: e.note }));
    if (e.t === "rejected")
      setLog((l) => (l.some((x) => x.kind === "tool" && x.id === e.id && x.state === "running") ? patch(l, e.id, { state: "caught", note: e.reason }) : [...l, { kind: "tool", id: e.id, name: e.name, target: "", state: "caught", result: null, note: e.reason }]));
    if (e.t === "case") setFile(structuredClone(e.file));
    if (e.t === "ask") {
      forget("answers");
      setQuestions(e.questions);
      setResume({ state: e.state, mark: logNow.current.length });
      setPhase("ask");
    }
    if (e.t === "done") {
      setFile(e.file);
      setResume(null);
      setPhase("done");
    }
    if (e.t === "share") setShare({ items: e.items, receipt: e.receipt, sent: false });
    if (e.t === "error") {
      setError(e.code);
      // A lost connection sends no state, but the last saved one is still good.
      setResume((r) => (e.state ? { state: e.state, mark: logNow.current.length } : e.code === "expired" || e.code === "bad_request" ? null : r));
      setPhase("error");
    }
    return e.t === "continue" ? { next: e.state } : {};
  }, []);

  const drive = useCallback(async (first: Record<string, unknown>) => {
    run.current?.abort();
    const abort = (run.current = new AbortController());
    setPhase("working");
    setError(null);
    let body: Record<string, unknown> | null = first;
    const lost = () => receive({ t: "error", code: "busy", message: "" });
    let cut = 0;
    try {
      for (let hop = 0; body && hop < 12; hop++) {
        let next: string | undefined, saved: string | undefined;
        const ended = await callAgent(body, (e) => {
          next = receive(e).next ?? next;
          if (e.t === "saved") saved = e.state;
        }, abort.signal);
        if (abort.signal.aborted) return;
        if (!ended) {
          // The connection dropped after some work was done, so carry on from the last finished step. Twice at most.
          if (!saved || ++cut > 2) return void lost();
          receive({ t: "continue", state: saved, rewind: true });
          next = saved;
        }
        body = next ? { state: next } : null;
      }
      if (body) lost();
    } catch {
      if (!abort.signal.aborted) lost();
    }
  }, [receive]);

  /** Empties the case but not what the person typed. */
  const reset = () => {
    run.current?.abort();
    for (const part of ["answers", "ticks", "draft"]) forget(part);
    setLog([]);
    setFile(null);
    setQuestions([]);
    setResume(null);
    setError(null);
    setRecorded(null);
    setShare(null);
    setPictureLost(false);
    setSoundLost(false);
    scrollTo({ top: 0 });
  };

  const begin = () => {
    reset();
    void drive({ text, situation, lang, ...(image ? { image, qr: codes } : sound ? { audio: sound.data } : {}) });
  };

  /** Goes back to the agent's last saved step, so the log doesn't show the same work twice. */
  const carryOn = (from: Resume, answers = from.answers) => {
    forget("answers");
    setResume({ ...from, answers });
    setLog((l) => l.slice(0, from.mark));
    void drive({ state: from.state, ...(answers ? { answers } : {}) });
  };

  const [rec, setRec] = useState<Recording | null>(null);
  useEffect(() => {
    void fetch("/api/recorded").then((r) => (r.status === 200 ? r.json() : null)).then(setRec, () => {});
  }, []);

  const replay = async () => {
    if (!rec) return;
    reset();
    const abort = (run.current = new AbortController());
    setLang(rec.lang);
    setText(rec.text);
    setSituation(rec.situation);
    setImage(null);
    setCodes([]);
    setSound(null);
    setRecorded(new Date(rec.recorded_at).toLocaleDateString(LOCALE[rec.lang], { day: "numeric", month: "long", year: "numeric" }));
    setPhase("working");
    let last = 0;
    for (const { at, e } of rec.events) {
      await new Promise((r) => setTimeout(r, Math.min(Math.max(at - last, 60), 1600)));
      if (abort.signal.aborted) return;
      last = at;
      if (e.t === "say" || e.t.startsWith("tool") || e.t === "rejected" || e.t === "case" || e.t === "done") receive(e);
    }
  };

  /** Clears the case from the page and from this tab. */
  const clear = () => {
    reset();
    setPhase("home");
    setText("");
    setSituation("paid");
    setImage(null);
    setCodes([]);
    setSound(null);
    forget();
  };

  return (
    <>
      <header className="board">
        <button className="mark" onClick={() => scrollTo({ top: 0, behavior: "smooth" })} aria-label="CyberSafe Assistant">
          <strong>CyberSafe Assistant</strong>
          <span lang="hi">साइबर सेफ़ असिस्टेंट</span>
          <span lang="mr">सायबर सेफ असिस्टंट</span>
        </button>
        <nav aria-label="Language">
          {(Object.keys(NAMES) as Lang[]).map((l) => (
            <button key={l} lang={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{NAMES[l]}</button>
          ))}
        </nav>
      </header>
      {phase === "home" ? (
        <Home
          t={t} text={text} setText={setText} situation={situation} setSituation={setSituation} image={image} codes={codes} setImage={(i, found) => { setImage(i); setCodes(found); setPictureLost(false); }}
          pictureLost={pictureLost} sound={sound} setSound={(s) => { setSound(s); setSoundLost(false); }} soundLost={soundLost} onClear={text || image || sound || pictureLost || soundLost ? clear : null}
          onStart={() => begin()} onPanic={() => setPanic(true)} onReplay={rec ? () => void replay() : null}
          onSample={(id) => {
            const s = SAMPLES.find((x) => x.id === id)!;
            setText(fillTimes(s.text));
            setSituation(s.situation);
            setImage(null);
            setCodes([]);
            setSound(null);
            setSoundLost(false);
            setPictureLost(false);
          }}
        />
      ) : (
        <CaseView
          t={t} lang={lang} phase={phase} text={text} image={image} codes={codes} log={log} file={file} questions={questions} error={error} recorded={recorded} share={share} onShared={() => setShare((s) => s && { ...s, sent: true })} situation={situation}
          onAnswer={(answers) => resume && carryOn(resume, answers)}
          onRetry={() => (recorded && rec ? void replay() : resume ? carryOn(resume) : begin())}
          onReplay={rec ? () => void replay() : null} onClear={clear}
        />
      )}
      {panic && <Panic t={t} onClose={() => { setPanic(false); setSituation("suspicious"); }} />}
    </>
  );
}

function patch(log: LogItem[], id: string, change: Partial<Extract<LogItem, { kind: "tool" }>>): LogItem[] {
  const i = log.findLastIndex((x) => x.kind === "tool" && x.id === id);
  return log.map((x, k) => (k === i && x.kind === "tool" ? { ...x, ...change } : x));
}

function Panic({ t, onClose }: { t: ReturnType<typeof translator>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="panic" onCancel={onClose} aria-labelledby="hang">
      <h2 id="hang">{t("hang")}</h2>
      <p>{t("hang1")}</p>
      <p>{t("hang2")}</p>
      <p>{t("hang3")}</p>
      <button className="btn" onClick={onClose}>{t("hung")}</button>
    </dialog>
  );
}
