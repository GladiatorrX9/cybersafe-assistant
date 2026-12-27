import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { T } from "./i18n.ts";
import { readCodes } from "./qr.ts";

type Box = [x: number, y: number, w: number, h: number];
const MAX = 1400;
/** Small QR codes in a photo need more detail than the AI does. This copy never leaves the phone. */
const MAX_QR = 2600;

/** Shows the screenshot so the person can black out private parts. Only the blacked-out copy leaves the phone. */
export function Redact({ file, t, onUse, onCancel }: { file: File; t: T; onUse: (dataUrl: string, codes: string[]) => void; onCancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const image = useRef<ImageBitmap | null>(null);
  const start = useRef<[number, number] | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [draft, setDraft] = useState<Box | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    let live = true;
    createImageBitmap(file).then((bmp) => {
      if (!live || !canvas.current) return;
      const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      canvas.current.width = Math.round(bmp.width * k);
      canvas.current.height = Math.round(bmp.height * k);
      image.current = bmp;
      setBoxes([]);
    }, onCancel);
    return () => void (live = false);
  }, [file]);

  useEffect(() => {
    const c = canvas.current, g = c?.getContext("2d");
    if (!c || !g || !image.current) return;
    g.drawImage(image.current, 0, 0, c.width, c.height);
    g.fillStyle = "#000";
    for (const b of draft ? [...boxes, draft] : boxes) g.fillRect(...b);
  }, [boxes, draft]);

  const at = (e: PointerEvent): [number, number] => {
    const c = canvas.current!, r = c.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height];
  };
  const box = (e: PointerEvent): Box => {
    const [x, y] = at(e), [sx, sy] = start.current!;
    return [Math.min(x, sx), Math.min(y, sy), Math.abs(x - sx), Math.abs(y - sy)];
  };

  /** Looks for QR codes in the covered copy, so a code that was blacked out stays private. */
  const use = async () => {
    const c = canvas.current!, bmp = image.current;
    setBusy(true);
    let codes: string[] = [];
    try {
      const k = bmp ? Math.min(1, MAX_QR / Math.max(bmp.width, bmp.height)) : 0;
      if (bmp && k * bmp.width > c.width) {
        const big = document.createElement("canvas");
        big.width = Math.round(bmp.width * k);
        big.height = Math.round(bmp.height * k);
        const g = big.getContext("2d")!, m = big.width / c.width;
        g.drawImage(bmp, 0, 0, big.width, big.height);
        for (const b of boxes) g.fillRect(b[0] * m, b[1] * m, b[2] * m, b[3] * m);
        codes = await readCodes(big);
      }
      if (!codes.length) codes = await readCodes(c);
    } catch { /* the agent is told that no code could be read */ }
    onUse(c.toDataURL("image/jpeg", 0.82), codes);
  };

  return (
    <dialog ref={dialog} className="redact" onCancel={onCancel} aria-labelledby="redact-title">
      <h2 id="redact-title">{t("redactT")}</h2>
      <p>{t("redact1")}</p>
      <div className="redact-pic">
        <canvas
          ref={canvas}
          onPointerDown={(e) => { start.current = at(e); e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => start.current && setDraft(box(e))}
          onPointerUp={(e) => { if (!start.current) return; const b = box(e); if (b[2] > 6 && b[3] > 6) setBoxes((x) => [...x, b]); start.current = null; setDraft(null); }}
        />
      </div>
      <div className="row">
        <button className="btn main" disabled={busy} onClick={() => void use()}>{t("usePic")}</button>
        <button className="btn" disabled={!boxes.length} onClick={() => setBoxes((b) => b.slice(0, -1))}>{t("undo")}</button>
        <button className="btn" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </dialog>
  );
}
