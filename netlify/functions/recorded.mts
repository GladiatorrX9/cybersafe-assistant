import type { Config } from "@netlify/functions";
import { readRecording } from "../../agent/recording.ts";

export default async () => {
  const r = await readRecording();
  if (!r) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  return Response.json(r, { headers: { "cache-control": "public, max-age=300" } });
};

export const config: Config = { path: "/api/recorded", method: "GET" };
