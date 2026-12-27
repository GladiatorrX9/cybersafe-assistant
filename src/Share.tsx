import { useState } from "react";
import type { Shareable } from "../agent/types.ts";
import type { T } from "./i18n.ts";

export interface Sharing { items: Shareable[]; receipt: string; sent: boolean }

/** Nothing is ticked at first and nothing goes out until the person presses the button. */
export function Share({ t, share, onSent }: { t: T; share: Sharing; onSent: () => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  if (share.sent) return <section className="share no-print"><p role="status"><strong>{t("shareDone")}</strong></p></section>;
  const send = async () => {
    setState("busy");
    const ok = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ receipt: share.receipt, picked }) }).then((r) => r.ok, () => false);
    if (ok) onSent();
    else setState("failed");
  };
  return (
    <section className="share no-print">
      <h2>{t("shareT")}</h2>
      <p>{t("share1")}</p>
      <div className="share-items">
        {share.items.map((x, i) => (
          <label key={i}>
            <input type="checkbox" checked={picked.includes(i)} onChange={() => setPicked(picked.includes(i) ? picked.filter((n) => n !== i) : [...picked, i])} />
            <span>{x.value}</span>
          </label>
        ))}
      </div>
      {state === "failed" && <p className="lost" role="status">{t("shareFailed")}</p>}
      <button className="btn" disabled={!picked.length || state === "busy"} onClick={() => void send()}>{t("shareSend")}</button>
      <p className="fine">{t("share2")}</p>
    </section>
  );
}
