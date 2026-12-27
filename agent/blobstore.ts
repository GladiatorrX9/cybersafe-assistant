import { getStore } from "@netlify/blobs";
import type { Entry, ReportStore } from "./reports.ts";

/** Each report is one small entry named by the scrambled item and the mark, so two reports at once can't overwrite each other. */
export function blobReports(): ReportStore {
  const store = () => getStore({ name: "reports", consistency: "strong" });
  return {
    save: async (item, mark, entry) => void (await store().setJSON(`${item}/${mark}`, entry)),
    find: async (item) => {
      const s = store();
      const { blobs } = await s.list({ prefix: `${item}/` });
      const all = await Promise.all(blobs.slice(0, 50).map((b) => s.get(b.key, { type: "json" }) as Promise<Entry | null>));
      return all.filter((e): e is Entry => !!e && typeof e.day === "string");
    },
  };
}
