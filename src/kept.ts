/** Keeps the open case in this browser tab, so a refresh doesn't lose it. Closing the tab or clearing the case removes it. */
import { useCallback, useState } from "react";
import type { AgentEvent, CaseFile, Question, Situation } from "../agent/types.ts";
import type { Sharing } from "./Share.tsx";
import type { LogItem } from "./CaseView.tsx";

const PREFIX = "case";
const PICTURE = "case:picture";

export type Trouble = Extract<AgentEvent, { t: "error" }>["code"] | "interrupted";
export type Phase = "home" | "working" | "ask" | "done" | "error";
/** Where the agent can carry on from: its sealed state, how much of the log came before it, and any answers just given. */
export interface Resume { state: string; mark: number; answers?: Record<string, string> }

export interface Kept {
  v: 1;
  phase: Phase;
  text: string;
  situation: Situation;
  log: LogItem[];
  file: CaseFile | null;
  questions: Question[];
  resume: Resume | null;
  error: Trouble | null;
  recorded: string | null;
  hasPicture: boolean;
  codes: string[];
  hasSound: boolean;
  share: Sharing | null;
}

const read = (key: string): unknown => {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
/** False when the browser has no room or doesn't allow storage. The case still works, but a refresh would lose it. */
const write = (key: string, value: unknown): boolean => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    try { sessionStorage.removeItem(key); } catch { /* storage is off */ }
    return false;
  }
};

export const keep = (k: Omit<Kept, "v">) => void (k.phase === "home" && !k.text && !k.hasPicture && !k.hasSound ? forget() : write(PREFIX, { v: 1, ...k }));
export const keepPicture = (data: string | null) => void (data ? write(PICTURE, data) : forget("picture"));

/** Removes everything kept, or only the parts whose name starts with `part`. */
export function forget(part?: string): void {
  try {
    const start = part ? `${PREFIX}:${part}` : PREFIX;
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(start)) sessionStorage.removeItem(key);
  } catch { /* storage is off */ }
}

/** Brings the case back after a refresh. A run that was cut off waits for the person, because starting it again uses the AI quota. */
export function restore(): (Kept & { picture: string | null; pictureLost: boolean; soundLost: boolean }) | null {
  const k = read(PREFIX) as Kept | null;
  if (k?.v !== 1 || !Array.isArray(k.log)) return null;
  const saved = read(PICTURE);
  const picture = k.hasPicture && typeof saved === "string" ? saved : null;
  const pictureLost = k.hasPicture && !picture;
  // A recording is too big to keep. Once it has been written out, the agent no longer needs it.
  const soundLost = !!k.hasSound && !k.resume && (k.phase === "home" || k.phase === "working" || k.phase === "error");
  const cut = k.phase === "working";
  const out = { ...k, picture, pictureLost, soundLost, log: k.log.filter((l) => l.kind === "say" || l.state !== "running") };
  if (cut) Object.assign(out, { phase: "error", error: "interrupted" });
  // Without its picture a run can't start over, so the person adds it again first.
  if (((pictureLost && !k.resume) || soundLost) && out.phase === "error") Object.assign(out, { phase: "home", error: null, log: [], file: null });
  return out;
}

/** State that survives a refresh, for small things such as ticks, edits and half-given answers. */
export function useKept<V>(name: string, first: V): [V, (v: V) => void] {
  const key = `${PREFIX}:${name}`;
  const [value, setValue] = useState<V>(() => (read(key) as V | null) ?? first);
  const set = useCallback((v: V) => { setValue(v); write(key, v); }, [key]);
  return [value, set];
}
