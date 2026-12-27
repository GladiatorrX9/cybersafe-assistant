import { createHash } from "node:crypto";

const env = (k: string) => Netlify.env.get(k) ?? "";
/** Signs a paused case and scrambles shared reports. Without its own secret it uses a one-way hash of the model key, which is just as hard to guess. */
export const secret = () => env("CASE_SECRET") || createHash("sha256").update(`case-seal:${env("GEMINI_API_KEY")}`).digest("hex");

declare const Netlify: { env: { get(k: string): string | undefined } };
