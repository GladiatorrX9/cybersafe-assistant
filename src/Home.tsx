import { useMemo, useRef, useState } from "react";
import type { Situation } from "../agent/types.ts";
import { mask } from "../agent/vault.ts";
import { Codes } from "./Codes.tsx";
import { Dial } from "./Dial.tsx";
import type { Key, T } from "./i18n.ts";
import { Redact } from "./Redact.tsx";
import { SAMPLES } from "./samples.ts";
import { Sound, type Recorded } from "./Sound.tsx";

const SITUATIONS: [Situation, Key][] = [["paid", "s_paid"], ["shared", "s_shared"], ["suspicious", "s_suspicious"]];

export function Home(p: {
  t: T;
  text: string;
  setText: (s: string) => void;
  situation: Situation;
  setSituation: (s: Situation) => void;
  image: string | null;
  setImage: (s: string | null, codes: string[]) => void;
  codes: string[];
  pictureLost: boolean;
  sound: Recorded | null;
  setSound: (s: Recorded | null) => void;
  soundLost: boolean;
  onClear: (() => void) | null;
  onStart: () => void;
  onPanic: () => void;
  onSample: (id: string) => void;
  onReplay: (() => void) | null;
}) {
  const { t } = p;
  const [picked, setPicked] = useState<File | null>(null);
  const [playing, setPlaying] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const soundInput = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const hidden = useMemo(() => mask(p.text, {}).hidden, [p.text]);
  const ready = p.text.trim().length >= 8 || !!p.image || !!p.sound;

  return (
    <main>
      <section className="hero">
        <div className="hero-words">
          <h1>{t("h1")}</h1>
          <p>{t("sub")}</p>
          <button className="oncall" onClick={p.onPanic}>{t("onCall")}</button>
        </div>
        <Dial minutes={null} tasks label="1930, bank, proof, complaint: the first hour" />
      </section>

      <form className="intake" onSubmit={(e) => { e.preventDefault(); if (ready) p.onStart(); }}>
        <fieldset>
          <legend>{t("situation")}</legend>
          <div className="pick">
            {SITUATIONS.map(([id, key]) => (
              <label key={id}>
                <input type="radio" name="situation" checked={p.situation === id} onChange={() => p.setSituation(id)} />
                <span>{t(key)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="paste">
          <label htmlFor="message">{t("paste")}</label>
          {p.onClear && <button type="button" className="link" onClick={p.onClear}>{t("clear")}</button>}
        </div>
        <textarea id="message" ref={box} value={p.text} maxLength={6000} rows={6} placeholder={t("placeholder")} onChange={(e) => p.setText(e.target.value)} />
        <div className="row">
          <button className="btn main" disabled={!ready}>{t("start")}</button>
          {p.image ? (
            <span className="pic"><img src={p.image} alt="" />{t("picAdded")}<button type="button" className="link" onClick={() => p.setImage(null, [])}>{t("removePic")}</button></span>
          ) : p.sound ? (
            <span className="pic"><span className="name">{p.sound.name}</span><button type="button" className="link" onClick={() => p.setSound(null)}>{t("removePic")}</button></span>
          ) : (
            <>
              <button type="button" className="btn" onClick={() => input.current?.click()}>{t("addPic")}</button>
              <button type="button" className="btn" onClick={() => soundInput.current?.click()}>{t("addSound")}</button>
            </>
          )}
          <input ref={soundInput} type="file" accept="audio/*,.opus,.ogg,.m4a,.mp3,.aac,.wav" hidden onChange={(e) => { setPlaying(e.target.files?.[0] ?? null); e.target.value = ""; }} />
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { setPicked(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        </div>
        <Codes t={t} codes={p.codes} />
        {p.pictureLost && <p className="lost" role="status">{t("picLost")}</p>}
        {p.soundLost && <p className="lost" role="status">{t("soundLost")}</p>}
        {hidden > 0 && <p className="hidden-note" role="status">{t(hidden === 1 ? "onePrivate" : "shortPrivacy", { n: hidden })}</p>}
        <p className="fine">{t("privacy")}</p>
        <div className="samples">
          <p>{t("trySample")}</p>
          <ul>
            {SAMPLES.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => { p.onSample(s.id); if (s.picture) void sample(s.picture).then(setPicked, () => {}); box.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>
                  <strong>{s.label}</strong>
                  <span>{s.hint}</span>
                </button>
              </li>
            ))}
            {p.onReplay && <li><button type="button" className="rec" onClick={p.onReplay}><strong>{t("recorded")}</strong><span>▶</span></button></li>}
          </ul>
        </div>
      </form>

      <section className="gap">
        <div><strong>{t("statA")}</strong><p>{t("statAt")}</p></div>
        <div className="gap-bar" aria-hidden="true"><i /></div>
        <div><strong>{t("statB")}</strong><p>{t("statBt")}</p></div>
        <a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287674&reg=48&lang=2" rel="noreferrer" target="_blank">{t("statSrc")}</a>
      </section>

      <section className="how">
        <h2>{t("howTitle")}</h2>
        <ol>
          {([["how1", "how1t"], ["how2", "how2t"], ["how3", "how3t"]] as [Key, Key][]).map(([a, b]) => (
            <li key={a}><h3>{t(a)}</h3><p>{t(b)}</p></li>
          ))}
        </ol>
      </section>
      <Foot t={t} />
      {playing && <Sound file={playing} t={t} onCancel={() => setPlaying(null)} onUse={(s) => { p.setSound(s); setPlaying(null); }} />}
      {picked && <Redact file={picked} t={t} onCancel={() => setPicked(null)} onUse={(d, codes) => { p.setImage(d, codes); setPicked(null); }} />}
    </main>
  );
}

/** The sample picture goes through the same steps as one the person adds. */
async function sample(path: string): Promise<File> {
  const res = await fetch(path);
  if (!res.ok) throw new Error("no picture");
  return new File([await res.blob()], "sample.png", { type: "image/png" });
}

export function Foot({ t }: { t: T }) {
  return (
    <footer>
      <p>{t("feelings")} <a href="tel:14416">14416</a></p>
      <p>{t("notLegal")}</p>
    </footer>
  );
}
