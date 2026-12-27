import { readPayload, type QrContent } from "../agent/qr.ts";
import type { T } from "./i18n.ts";

/** Says what each QR code in the picture would do. It needs no AI, so it shows as soon as the picture is added. */
export function Codes({ t, codes }: { t: T; codes: string[] }) {
  if (!codes.length) return null;
  const read = codes.map(readPayload);
  return (
    <ul className="codes">
      {read.map((c, i) => (
        <li key={i} className={c.kind === "device" ? "bad" : ""}>
          <strong>{words(t, c)}</strong>
          {c.kind === "pay" && <span>{t("qrPin")}</span>}
        </li>
      ))}
    </ul>
  );
}

function words(t: T, c: QrContent): string {
  if (c.kind === "pay") return c.amount ? t("qrPayAmount", { x: c.payee, a: `₹${c.amount}` }) : t("qrPay", { x: c.payee });
  if (c.kind === "link") return t("qrLink", { x: c.host });
  if (c.kind === "device") return t("qrDevice", { x: c.app });
  return t("qrOther", { x: c.kind === "wifi" ? `Wi-Fi ${c.network}` : c.kind === "call" ? c.number : c.text });
}
