import type { AgentEvent } from "../agent/types.ts";

/** Sends one request and reads the agent's events as they arrive. False means the connection ended before the agent did. */
export async function callAgent(body: Record<string, unknown>, onEvent: (e: AgentEvent) => void, signal: AbortSignal): Promise<boolean> {
  const res = await fetch("/api/agent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) {
    const e = (await res.json().catch(() => null)) as AgentEvent | null;
    onEvent(e?.t === "error" ? e : { t: "error", code: res.status === 429 ? "limit" : "busy", message: "" });
    return true;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let ended = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    for (let i = buffer.indexOf("\n\n"); i >= 0; i = buffer.indexOf("\n\n")) {
      const line = buffer.slice(0, i);
      buffer = buffer.slice(i + 2);
      if (!line.startsWith("data: ")) continue;
      const e = JSON.parse(line.slice(6)) as AgentEvent;
      if (e.t === "done" || e.t === "ask" || e.t === "continue" || e.t === "error") ended = true;
      onEvent(e);
    }
  }
  return ended;
}
