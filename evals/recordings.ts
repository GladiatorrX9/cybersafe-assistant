import type { MatrixCase } from "./matrix.ts";

/** Four made-up recordings in computer voices, made by evals/speak.py. The right answers were fixed before the first run. */
const rec = (id: string, truth: MatrixCase["truth"], name: string, input: string, lang: MatrixCase["lang"] = "en") => ({ id, truth, name, lang, situation: "suspicious" as const, input });

export const RECORDINGS = [
  rec("R1", "scam", "Call from fake customs, two speakers, M4A", "r1.m4a"),
  rec("R2", "genuine", "Voice note about a late train, OGG", "r2.ogg"),
  rec("R3", "scam", "Voice note that asks for an OTP, Hindi, OGG", "r3.ogg", "hi"),
  rec("R4", "genuine", "School meeting, Marathi, MP3", "r4.mp3", "mr"),
];
