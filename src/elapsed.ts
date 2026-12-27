import { useEffect, useState } from "react";

/** "2026-12-27 02:05 IST" as a time in milliseconds. */
export const istTime = (stamp: string) => Date.parse(stamp.replace(" IST", ":00+05:30").replace(" ", "T"));

/** Minutes since the money left. It moves by itself, and catches up when the phone wakes or the tab comes back. */
export function useElapsed(paidAt: string, atLeast: number, live: boolean): number {
  const now = () => {
    const m = Math.floor((Date.now() - istTime(paidAt)) / 60_000);
    return live && m > atLeast ? m : atLeast;
  };
  const [minutes, setMinutes] = useState(now);
  useEffect(() => {
    const tick = () => setMinutes(now());
    tick();
    if (!live) return;
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, [paidAt, atLeast, live]);
  return minutes;
}
