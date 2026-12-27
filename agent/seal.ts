/**
 * The server keeps nothing. A paused case travels to the browser and back, sealed with an HMAC,
 * so nobody can edit the history and use the endpoint as a free chatbot.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE = 6 * 3_600_000;

export function seal(data: unknown, secret: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ at: now, data })).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

export function unseal<T>(sealed: string, secret: string, now = Date.now()): T | null {
  const [body, mac] = sealed.split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", secret).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const { at, data } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { at: number; data: T };
    return now - at > MAX_AGE ? null : data;
  } catch {
    return null;
  }
}
