import { useEffect, useRef, useState } from "react";
import { AUDIO, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS } from "../agent/audio.ts";
import type { Key, T } from "./i18n.ts";

export interface Recorded { name: string; data: string }

const base64 = (file: File) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).replace(/^[^,]*,/, ""));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });

export const kindOf = (name: string) => AUDIO[name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ""];

/** Plays the recording back and says plainly what can't be hidden in it, before any of it leaves the phone. */
export function Sound({ file, t, onUse, onCancel }: { file: File; t: T; onUse: (s: Recorded) => void; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const kind = kindOf(file.name);
  const [src, setSrc] = useState("");
  const [problem, setProblem] = useState<Key | null>(!kind ? "soundKind" : file.size > MAX_AUDIO_BYTES ? "soundBig" : null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const use = async () => {
    setBusy(true);
    try {
      onUse({ name: file.name, data: `data:${kind};base64,${await base64(file)}` });
    } catch {
      setProblem("soundKind");
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialog} className="redact" onCancel={onCancel} aria-labelledby="sound-title">
      <h2 id="sound-title">{t("soundT")}</h2>
      <p>{t(problem ?? "sound1")}</p>
      {src && kind && <audio controls src={src} onLoadedMetadata={(e) => { const s = e.currentTarget.duration; if (Number.isFinite(s) && s > MAX_AUDIO_SECONDS) setProblem("soundBig"); }} />}
      <div className="row">
        {!problem && <button className="btn main" disabled={busy} onClick={() => void use()}>{t("useSound")}</button>}
        <button className="btn" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </dialog>
  );
}
