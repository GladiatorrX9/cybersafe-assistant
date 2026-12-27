import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newRun, run } from "../agent/loop.ts";
import { reports, seenFact, shareable, type Entry, type ReportStore } from "../agent/reports.ts";
import { emptyCase, type AgentEvent, type CheckResult } from "../agent/types.ts";
import { isBuiltIn, SAMPLES, fillTimes } from "../src/samples.ts";
import { lookups, scripted } from "./fake.ts";

function memory() {
  const kept = new Map<string, Entry>();
  const store: ReportStore = {
    save: async (item, mark, entry) => void kept.set(`${item}/${mark}`, entry),
    find: async (item) => [...kept].filter(([k]) => k.startsWith(`${item}/`)).map(([, v]) => v),
  };
  return { kept, r: reports(store, "secret") };
}
const upi = { kind: "upi" as const, value: "Fake.Desk@oksample" };

describe("reports shared by people", () => {
  it("count each connection once, and forget after 180 days", async () => {
    const { r } = memory();
    for (let i = 0; i < 5; i++) await r.share(upi, "bank_or_kyc", "203.0.113.1", "2026-12-27");
    assert.equal((await r.seen("upi", "fake.desk@oksample", "2026-12-28"))!.count, 1);
    await r.share(upi, "job_or_task", "203.0.113.2", "2026-12-28");
    await r.share(upi, "job_or_task", "203.0.113.3", "2026-12-26");
    assert.deepEqual(await r.seen("upi", "FAKE.DESK@oksample", "2026-12-28"), { count: 3, last: "2026-12-28", kind: "job_or_task" });
    assert.equal(await r.seen("upi", "fake.desk@oksample", "2027-08-01"), null);
    assert.equal(await r.seen("upi", "other@oksample", "2026-12-28"), null);
  });

  it("keep nothing readable: no number, no address, only a code, the kind and the day", async () => {
    const { kept, r } = memory();
    await r.share({ kind: "phone", value: "+91 98765 01234" }, "other", "203.0.113.1", "2026-12-27");
    const all = JSON.stringify([...kept]);
    for (const secret of ["98765", "01234", "203.0.113"]) assert.ok(!all.includes(secret), secret);
    assert.deepEqual([...kept.values()], [{ day: "2026-12-27", kind: "other" }]);
    assert.equal((await r.seen("phone", "9876501234", "2026-12-27"))!.count, 1, "the same number in another form is found");
  });

  it("are mentioned as unverified, and change a result only from three people on", async () => {
    const { r } = memory();
    const check = async () => {
      const events: AgentEvent[] = [];
      const s = newRun({ text: "Pay fake.desk@oksample today", lang: "en", situation: "suspicious", nowMs: Date.now() });
      await run(s, { model: scripted([{ calls: [["check_upi_id", { upi_id: "[UPI_1]", claimed_owner: "a shop" }]] }]), fetcher: lookups(), emit: (e) => events.push(e), budgetMs: 1e9, seen: (k, v) => r.seen(k, v, "2026-12-27") }).catch(() => {});
      return s.file.checks[0]!;
    };
    assert.ok(!(await check()).facts.join().includes("Reported here"));
    await r.share(upi, "bank_or_kyc", "a", "2026-12-27");
    const one = await check();
    assert.equal(one.status, "info");
    assert.ok(one.facts.some((f) => /Reported here once .*Nobody has verified/.test(f)));
    await r.share(upi, "bank_or_kyc", "b", "2026-12-27");
    await r.share(upi, "bank_or_kyc", "c", "2026-12-27");
    assert.equal((await check()).status, "warn");
    assert.match(seenFact({ count: 3, last: "2026-12-27", kind: "other" }), /3 times/);
  });

  it("offer only what a scam used, and never an official, shared or shortened site", () => {
    const c = (tool: string, target: string, more: Partial<CheckResult> = {}): CheckResult => ({ tool, target, status: "info", summary: "", facts: [], ...more });
    const file = emptyCase("x");
    file.checks = [c("check_upi_id", "a@oksample"), c("check_upi_id", "A@oksample"), c("check_phone_number", "91234 50987"), c("inspect_link", "evil.top", { status: "bad" }), c("inspect_link", "sbi.bank.in", { status: "good" }), c("inspect_link", "docs.google.com", { shared: true }), c("inspect_link", "bit.ly"), c("lookup_ifsc", "HDFC0000001"), c("check_sms_sender", "AX-HDFCBK-S")];
    assert.deepEqual(shareable(file), [], "nothing before a scam verdict");
    file.verdict = { level: "likely_genuine", scam_type: "", headline: "", reasons: [], uncertainty: "", rule_ids: [] };
    assert.deepEqual(shareable(file), []);
    file.verdict.level = "scam";
    assert.deepEqual(shareable(file).map((x) => x.value), ["a@oksample", "91234 50987", "evil.top"]);
  });

  it("never come from the built-in samples", () => {
    for (const s of SAMPLES.filter((x) => x.text)) assert.ok(isBuiltIn(fillTimes(s.text)), s.id);
    assert.ok(!isBuiltIn("") && !isBuiltIn("Pay me now please"));
  });
});
