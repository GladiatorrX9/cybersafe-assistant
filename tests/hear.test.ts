import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AUDIO } from "../agent/audio.ts";
import { newRun, run } from "../agent/loop.ts";
import type { AgentEvent } from "../agent/types.ts";
import { lookups, scripted, type Scripted } from "./fake.ts";

const words = "Speaker 1: This is the bank. Call me on 9876501234 and pay 45000 to safe.desk@oksample now.\nSpeaker 2: Why?";
const wrote = (transcript: string, clear = "all"): Scripted => ({ calls: [["write_transcript", { transcript, clear }]] });
const SOUND = "SOUNDSOUND";

async function play(turns: Scripted[], text = "") {
  const events: AgentEvent[] = [];
  const seen: any[][] = [];
  const s = newRun({ text, lang: "en", situation: "suspicious", nowMs: Date.now(), audio: { mime: AUDIO.opus!, data: SOUND } });
  const saved: string[] = [];
  const outcome = run(s, { model: scripted(turns, seen), fetcher: lookups(), emit: (e) => events.push(structuredClone(e)), budgetMs: 1e9, checkpoint: () => void saved.push(JSON.stringify(s)) });
  return { s, events, seen, saved, outcome: await outcome.catch((e) => e.code as string) };
}

describe("recordings", () => {
  it("are heard once, then only the hidden-details text goes on", async () => {
    const r = await play([wrote(words), { calls: [["log_evidence", { items: [{ quote: "pay 45000 to", flag: "a", why: "b" }] }], ["give_verdict", { asks_for: "money", category: "other", level: "scam", scam_type: "x", headline: "x", reasons: ["x"], uncertainty: "", rule_ids: [] }]] }]);
    assert.ok(JSON.stringify(r.seen[0]).includes(SOUND));
    const after = JSON.stringify(r.seen.slice(1));
    for (const secret of [SOUND, "9876501234", "safe.desk"]) assert.ok(!after.includes(secret), secret);
    assert.ok(!r.saved[0]!.includes(SOUND), "the saved case doesn't carry the sound");
    assert.equal(r.s.file.transcript, words);
    assert.equal(r.s.file.evidence[0]!.quote, "pay 45000 to");
    assert.ok(r.events.some((e) => e.t === "rejected" && /not checked: UPI ID safe\.desk@oksample.*phone number 9876501234/.test(e.reason)), "what was said is checked too");
  });

  it("stop with a clear reason when there is no speech", async () => {
    for (const t of ["", "Speaker 1: [unclear] [unclear]"]) assert.equal((await play([wrote(t, "little")])).outcome, "unheard");
  });

  it("a caller's own number is never given as the person's number", async () => {
    const r = await play([wrote("Speaker 1: I am from the bank, my number is 9876501234, call me now."), { calls: [["write_draft", { kind: "family_note", subject: "", body: "Please call me on [PHONE_1]." }]] }]);
    assert.equal(r.s.file.drafts[0]!.body, "Please call me on [your phone number].");
  });
});
