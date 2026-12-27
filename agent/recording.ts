/** A real run of the built-in, made-up sample case is kept once, so people can still watch the agent when the free quota is used up. */
import { getStore } from "@netlify/blobs";
import { isSample } from "../src/samples.ts";
import type { RunState } from "./loop.ts";
import type { Recording } from "./types.ts";

export { isSample };

/** Raise the number to record a fresh run after a change to the agent. */
const KEY = "arrest-4";
const store = () => getStore("recordings");

export async function keepRecording(s: RunState): Promise<void> {
  if (!s.tape || !isSample(s.file.text) || s.file.drafts.length < 3 || s.file.verdict?.level !== "scam") return;
  const recording: Recording = { recorded_at: new Date(s.tape.from).toISOString(), lang: s.lang, situation: s.situation, text: s.file.text, model: s.model, events: s.tape.events };
  try {
    await store().setJSON(KEY, recording, { onlyIfNew: true });
  } catch {
    // A recording is a bonus. The person's case is already finished, so a storage fault must not reach them.
  }
}

export async function readRecording(): Promise<Recording | null> {
  try {
    return (await store().get(KEY, { type: "json" })) as Recording | null;
  } catch {
    return null;
  }
}
