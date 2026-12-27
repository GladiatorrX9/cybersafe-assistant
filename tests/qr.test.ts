import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import decode from "qr/decode.js";
import { newRun, run } from "../agent/loop.ts";
import { qrCheck, readPayload } from "../agent/qr.ts";
import type { AgentEvent } from "../agent/types.ts";
import { uncheckedIndicators } from "../agent/gates.ts";
import { QR_CASES } from "../evals/qr.ts";
import { lookups, scripted } from "./fake.ts";

/** Just enough of PNG for the test pictures: 8-bit RGB, not interlaced. */
function pixels(file: string) {
  const b = readFileSync(new URL(`../evals/screenshots/${file}`, import.meta.url));
  let width = 0, height = 0;
  const parts: Buffer[] = [];
  for (let i = 8; i < b.length; ) {
    const size = b.readUInt32BE(i), kind = b.toString("latin1", i + 4, i + 8), at = i + 8;
    if (kind === "IHDR") { width = b.readUInt32BE(at); height = b.readUInt32BE(at + 4); assert.deepEqual([...b.subarray(at + 8, at + 13)], [8, 2, 0, 0, 0]); }
    if (kind === "IDAT") parts.push(b.subarray(at, at + size));
    i = at + size + 4;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = width * 3, out = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (row + 1)]!;
    for (let x = 0; x < row; x++) {
      const a = x >= 3 ? out[y * row + x - 3]! : 0, up = y ? out[(y - 1) * row + x]! : 0, c = x >= 3 && y ? out[(y - 1) * row + x - 3]! : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      out[y * row + x] = raw[y * (row + 1) + 1 + x]! + (f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0);
    }
  }
  return { width, height, data: out };
}

describe("QR codes", () => {
  it("reads every test picture back exactly, with code and no AI", () => {
    for (const c of QR_CASES) assert.equal(decode(pixels(c.input), { timeLimit: 2000 }), c.payload, c.id);
  });

  it("shows who a payment code pays and how much", () => {
    const pay = readPayload(QR_CASES[0]!.payload);
    assert.deepEqual(pay, { kind: "pay", payee: "army.buyer77@oksample", name: "Advance Payment Credit", amount: "4,500", note: "Receive Rs 4500", auto: false });
    assert.match(qrCheck(pay).summary, /pays army\.buyer77@oksample Rs 4,500/);
    assert.match(qrCheck(pay).facts[0]!, /always sends money out/);
    const shop = readPayload(QR_CASES[3]!.payload);
    assert.ok(shop.kind === "pay" && shop.payee === "saikirana@sbi" && shop.name === "SAI KIRANA STORES" && shop.amount === "");
    const auto = readPayload("upi://mandate?pa=x.y@ybl&am=999");
    assert.ok(auto.kind === "pay" && auto.auto);
  });

  it("knows links, sign-in codes and plain text apart", () => {
    assert.deepEqual(readPayload("https://sbi-kyc-renew.top/scan"), { kind: "link", url: "https://sbi-kyc-renew.top/scan", host: "sbi-kyc-renew.top" });
    assert.equal(qrCheck(readPayload(QR_CASES[2]!.payload)).status, "bad");
    assert.equal(readPayload("tg://login?token=abc").kind, "device");
    assert.equal(readPayload("WIFI:T:WPA;S:Cafe;P:secret;;").kind, "wifi");
    assert.ok(!JSON.stringify(readPayload("WIFI:T:WPA;S:Cafe;P:secret;;")).includes("secret"));
    assert.equal(readPayload("Table 14").kind, "text");
    assert.equal(readPayload("upi://pay?pa=&am=5").kind, "text");
    assert.equal(readPayload("0002010102").kind, "text");
  });

  it("puts what is in the code through the same checks, and hides it from the model", async () => {
    const events: AgentEvent[] = [];
    const seen: any[][] = [];
    const s = newRun({ text: "", lang: "en", situation: "suspicious", nowMs: Date.now(), image: { mime: "image/jpeg", data: "AAAA" }, qr: [QR_CASES[0]!.payload, QR_CASES[1]!.payload] });
    assert.deepEqual(uncheckedIndicators(s.masked, new Set(), s.vault).map((x) => x.split(" ")[0]), ["link", "UPI"]);
    await run(s, { model: scripted([{ calls: [["log_evidence", { items: [{ quote: "note: Receive Rs 4500", flag: "a", why: "b" }] }], ["finish_case", { closing: "x" }]] }], seen), fetcher: lookups(), emit: (e) => events.push(e), budgetMs: 1e9 }).catch(() => {});
    assert.ok(events.some((e) => e.t === "tool_end" && e.name === "read_qr" && /pays army/.test(e.result!.summary)));
    assert.ok(!JSON.stringify(seen[0]).includes("army.buyer77"));
    assert.equal(s.file.evidence.length, 1);
  });

  it("tells the model when no code could be read, so it doesn't guess", () => {
    const s = newRun({ text: "", lang: "en", situation: "suspicious", nowMs: Date.now(), image: { mime: "image/jpeg", data: "AAAA" } });
    assert.match(JSON.stringify(s.history), /could not read one/);
  });
});
